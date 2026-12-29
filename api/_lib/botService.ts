import { GoogleGenAI } from "@google/genai";

const PRIMARY_MODEL = "gemini-3.5-flash-lite";
const FALLBACK_MODEL = "gemini-helium";

type HttpError = Error & { status?: number; retryable?: boolean };

function makeHttpError(message: string, status: number, retryable = false): HttpError {
  const err = new Error(message) as HttpError;
  err.status = status;
  err.retryable = retryable;
  return err;
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw makeHttpError(
      "GEMINI_API_KEY is not configured on the server. Add it in your hosting Environment Variables and redeploy.",
      500,
      false
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

function isAuthError(err: unknown): boolean {
  const e = err as { status?: number; message?: string };
  const msg = e?.message || "";
  return (
    e?.status === 401 ||
    e?.status === 403 ||
    /API_KEY_INVALID|PERMISSION_DENIED/i.test(msg)
  );
}

function mapStreamErrorCode(code?: string): number {
  const normalized = (code || "").toLowerCase();
  if (normalized.includes("rate_limit") || normalized.includes("quota") || normalized.includes("resource_exhausted")) {
    return 429;
  }
  if (normalized.includes("service_unavailable") || normalized.includes("overloaded") || normalized.includes("internal")) {
    return 503;
  }
  if (normalized.includes("unauthenticated") || normalized.includes("permission")) {
    return 403;
  }
  if (normalized.includes("invalid_argument")) {
    return 400;
  }
  return 500;
}

export function extractApiError(err: unknown): { status: number; message: string } {
  const e = err as { status?: number; message?: string; code?: number };
  const rawMessage = e?.message || "Unexpected server error while generating trading bot code.";

  if (isAuthError(err)) {
    return {
      status: 403,
      message: "Gemini API key is missing or invalid. Please check GEMINI_API_KEY in Environment Variables / Secrets.",
    };
  }
  if (/RESOURCE_EXHAUSTED|rate limit|quota/i.test(rawMessage) || e?.status === 429) {
    return {
      status: 429,
      message: "Rate limit or daily quota reached for the Gemini API. Please wait a moment and try again.",
    };
  }
  if (/service_unavailable|high demand|overloaded/i.test(rawMessage) || e?.status === 503) {
    return {
      status: 503,
      message: "The AI service is temporarily experiencing high demand. Please try again in a few seconds.",
    };
  }
  if (/timed? out|aborted/i.test(rawMessage) || e?.status === 504) {
    return {
      status: 504,
      message: "The AI model took too long to respond. Please try again or pick MT5 / MT4 individually.",
    };
  }
  return {
    status: typeof e?.status === "number" && e.status >= 400 && e.status < 600 ? e.status : 500,
    message: rawMessage,
  };
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(makeHttpError(`${label} timed out after ${Math.round(ms / 1000)}s.`, 504, true));
    }, ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function extractInteractionText(interaction: unknown): string {
  const obj = interaction as {
    output_text?: string;
    steps?: Array<{ type?: string; content?: Array<{ type?: string; text?: string }> }>;
  };
  if (typeof obj?.output_text === "string" && obj.output_text.trim().length > 0) {
    return obj.output_text;
  }
  if (Array.isArray(obj?.steps)) {
    const parts: string[] = [];
    for (const step of obj.steps) {
      if (step?.type === "model_output" && Array.isArray(step.content)) {
        for (const c of step.content) {
          if (c?.type === "text" && typeof c.text === "string") {
            parts.push(c.text);
          }
        }
      }
    }
    if (parts.length > 0) return parts.join("");
  }
  return "";
}

function parseJsonResponse<T>(text: string | undefined): T {
  if (!text || !text.trim()) {
    throw makeHttpError("The AI model returned an empty response. Please try again.", 502, true);
  }
  const trimmed = text.trim();
  const unwrapped = trimmed.startsWith("```")
    ? trimmed.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim()
    : trimmed;

  try {
    return JSON.parse(unwrapped) as T;
  } catch {
    const objectMatch = unwrapped.match(/\{[\s\S]*\}/);
    if (objectMatch) {
      try {
        return JSON.parse(objectMatch[0]) as T;
      } catch {
        // Fall through to retryable error
      }
    }
    throw makeHttpError(
      "The AI model returned an incomplete response. Please try again.",
      502,
      true
    );
  }
}

function stripCodeFences(code: string): string {
  const trimmed = (code || "").trim();
  if (!trimmed.startsWith("```")) return trimmed;
  return trimmed
    .replace(/^```(?:mql5|mql4|mq5|mq4|cpp|c\+\+|c)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();
}

function sanitizeAndValidateBot(
  raw: GeneratedBotPayload,
  platform: "mt5" | "mt4"
): GeneratedBotPayload {
  let mq5Code = typeof raw.mq5Code === "string" ? stripCodeFences(raw.mq5Code) : "";
  let mq4Code = typeof raw.mq4Code === "string" ? stripCodeFences(raw.mq4Code) : "";

  if (platform === "mt5") {
    mq4Code = "";
    // #property strict is MQL4-only and triggers unnecessary warnings in MT5 MetaEditor
    mq5Code = mq5Code.replace(/^\s*#property\s+strict\s*$/gm, "").replace(/\n{3,}/g, "\n\n").trim();
    if (!mq5Code || (!mq5Code.includes("OnTick") && !mq5Code.includes("OnInit"))) {
      throw makeHttpError("Generated MT5 code was incomplete. Please try again.", 502, true);
    }
    const opens = (mq5Code.match(/\{/g) || []).length;
    const closes = (mq5Code.match(/\}/g) || []).length;
    if (opens === 0 || opens !== closes) {
      throw makeHttpError("Generated MT5 code was truncated. Please try again.", 502, true);
    }
  } else {
    mq5Code = "";
    if (!mq4Code || (!mq4Code.includes("OnTick") && !mq4Code.includes("OnInit"))) {
      throw makeHttpError("Generated MT4 code was incomplete. Please try again.", 502, true);
    }
    if (!/#property\s+strict/.test(mq4Code)) {
      mq4Code = `#property strict\n${mq4Code}`;
    }
    const opens = (mq4Code.match(/\{/g) || []).length;
    const closes = (mq4Code.match(/\}/g) || []).length;
    if (opens === 0 || opens !== closes) {
      throw makeHttpError("Generated MT4 code was truncated. Please try again.", 502, true);
    }
  }

  return {
    botName:
      typeof raw.botName === "string" && raw.botName.trim()
        ? raw.botName.trim().replace(/[^A-Za-z0-9_]/g, "_")
        : "CHINEXHUB_EA",
    strategySummary:
      typeof raw.strategySummary === "string" && raw.strategySummary.trim()
        ? raw.strategySummary.trim()
        : `Custom ${platform.toUpperCase()} Expert Advisor generated by CHINEXHUB.`,
    keyRules: Array.isArray(raw.keyRules) ? raw.keyRules.filter(Boolean) : [],
    mq5Code,
    mq4Code,
    inputNotes: Array.isArray(raw.inputNotes) ? raw.inputNotes : [],
    warnings: Array.isArray(raw.warnings) && raw.warnings.length > 0
      ? raw.warnings
      : ["Backtest in MetaTrader Strategy Tester and forward-test on a demo account before trading live funds."],
  };
}

const generateBotSchema = {
  type: "object",
  properties: {
    botName: {
      type: "string",
      description: "Clean file-safe Expert Advisor name using letters, numbers, and underscores only.",
    },
    strategySummary: {
      type: "string",
      description: "Concise 2-3 sentence summary explaining how the generated bot enters, filters, manages risk, and exits trades.",
    },
    keyRules: {
      type: "array",
      items: { type: "string" },
      description: "4 to 8 short bullet statements listing the exact Buy, Sell, Filter, Exit, and Risk rules implemented in the code.",
    },
    mq5Code: {
      type: "string",
      description: "Complete, self-contained, ready-to-compile MQL5 Expert Advisor source code for MetaTrader 5. Empty string only if platform is strictly mt4.",
    },
    mq4Code: {
      type: "string",
      description: "Complete, self-contained, ready-to-compile MQL4 Expert Advisor source code for MetaTrader 4. Empty string only if platform is strictly mt5.",
    },
    inputNotes: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          description: { type: "string" },
        },
        required: ["name", "description"],
      },
      description: "Key input parameters exposed in MetaTrader's Inputs tab.",
    },
    warnings: {
      type: "array",
      items: { type: "string" },
      description: "Practical testing/risk reminders (e.g., test on demo, verify broker symbol suffix or stop levels).",
    },
  },
  required: ["botName", "strategySummary", "keyRules", "mq5Code", "mq4Code", "inputNotes", "warnings"],
};

const parseIdeaSchema = {
  type: "object",
  properties: {
    suggestedName: { type: "string" },
    platform: { type: "string", enum: ["mt5", "mt4", "both"] },
    strategyType: {
      type: "string",
      enum: [
        "basic",
        "classic-grid",
        "reverse-grid",
        "hedged-grid",
        "recovery-zone",
        "trend-hedging",
        "range-hedging",
        "classic-martingale",
        "anti-martingale",
      ],
    },
    symbolHint: { type: "string" },
    lotMode: { type: "string", enum: ["fixed", "risk-percent", "balance-ratio"] },
    lotValue: { type: "number" },
    maxOrders: { type: "integer" },
    stopLossType: { type: "string", enum: ["none", "fixed-pips", "atr", "candle-hl", "swing-hl"] },
    stopLossParam: { type: "string" },
    stopLossValue: { type: "number" },
    takeProfitType: { type: "string", enum: ["none", "fixed-pips", "rr-ratio", "atr", "opposite-signal"] },
    takeProfitParam: { type: "string" },
    takeProfitValue: { type: "number" },
    trailingType: { type: "string", enum: ["none", "fixed-pips", "step-trailing", "atr", "break-even"] },
    trailingValue: { type: "number" },
    authorizedOrders: { type: "string", enum: ["all", "buy", "sell"] },
    closeOnTrendChange: { type: "boolean" },
    tradingMode: { type: "string", enum: ["automatic", "manual"] },
    startHour: { type: "string" },
    endHour: { type: "string" },
    startDay: { type: "string" },
    endDay: { type: "string" },
    entrySignals: {
      type: "array",
      items: {
        type: "object",
        properties: {
          indicatorId: {
            type: "string",
            enum: [
              "ma-cross",
              "rsi",
              "macd",
              "bollinger",
              "stochastic",
              "atr",
              "adx",
              "ichimoku",
              "psar",
              "cci",
              "supertrend",
              "price-breakout",
            ],
          },
          timeframe: {
            type: "string",
            enum: ["CURRENT", "M1", "M5", "M15", "M30", "H1", "H4", "D1", "W1"],
          },
          rule: { type: "string" },
          parameters: { type: "string" },
        },
        required: ["indicatorId", "timeframe", "rule", "parameters"],
      },
    },
    trendFilters: {
      type: "array",
      items: {
        type: "object",
        properties: {
          indicatorId: {
            type: "string",
            enum: [
              "ma-cross",
              "rsi",
              "macd",
              "bollinger",
              "stochastic",
              "atr",
              "adx",
              "ichimoku",
              "psar",
              "cci",
              "supertrend",
              "price-breakout",
            ],
          },
          timeframe: {
            type: "string",
            enum: ["CURRENT", "M1", "M5", "M15", "M30", "H1", "H4", "D1", "W1"],
          },
          rule: { type: "string" },
          parameters: { type: "string" },
        },
        required: ["indicatorId", "timeframe", "rule", "parameters"],
      },
    },
    exitSignals: {
      type: "array",
      items: {
        type: "object",
        properties: {
          indicatorId: {
            type: "string",
            enum: [
              "ma-cross",
              "rsi",
              "macd",
              "bollinger",
              "stochastic",
              "atr",
              "adx",
              "ichimoku",
              "psar",
              "cci",
              "supertrend",
              "price-breakout",
            ],
          },
          timeframe: {
            type: "string",
            enum: ["CURRENT", "M1", "M5", "M15", "M30", "H1", "H4", "D1", "W1"],
          },
          rule: { type: "string" },
          parameters: { type: "string" },
        },
        required: ["indicatorId", "timeframe", "rule", "parameters"],
      },
    },
    explanation: { type: "string" },
  },
  required: [
    "suggestedName",
    "platform",
    "strategyType",
    "lotMode",
    "lotValue",
    "maxOrders",
    "stopLossType",
    "stopLossValue",
    "takeProfitType",
    "takeProfitValue",
    "trailingType",
    "trailingValue",
    "authorizedOrders",
    "closeOnTrendChange",
    "tradingMode",
    "entrySignals",
    "trendFilters",
    "exitSignals",
    "explanation",
  ],
};

export interface GeneratedBotPayload {
  botName: string;
  strategySummary: string;
  keyRules: string[];
  mq5Code: string;
  mq4Code: string;
  inputNotes: Array<{ name: string; description: string }>;
  warnings: string[];
}

export type StreamEvent =
  | { type: "status"; message: string }
  | { type: "progress"; message: string; chars: number }
  | { type: "result"; data: GeneratedBotPayload }
  | { type: "error"; status: number; error: string };

function buildPlatformPrompt(params: {
  mode: unknown;
  config: unknown;
  idea: unknown;
  platform: "mt5" | "mt4";
  botName: unknown;
}) {
  const { mode, config, idea, platform, botName } = params;

  const platformRules =
    platform === "mt5"
      ? `Generate MQL5 (.mq5) ONLY and set mq4Code to "".
- Include #property copyright "CHINEXHUB", #property version "1.00", #property description, and #include <Trade\\Trade.mqh>. Do NOT include #property strict (MQL4-only).
- Instantiate CTrade trade; configure trade.SetExpertMagicNumber(InpMagicNumber), trade.SetDeviationInPoints(InpSlippage), and trade.SetTypeFillingBySymbol(_Symbol) inside OnInit().
- Expose clean input parameters prefixed with Inp (lot size / risk %, daily max loss %, max orders, max spread in points, slippage, magic number, SL/TP, break-even/trailing stop, indicator periods, trading hours/days, alerts).
- Create indicator handles (iMA, iRSI, iMACD, iBands, iStochastic, iATR, iADX, iIchimoku, iSAR, iCCI) in OnInit(), validate each against INVALID_HANDLE, and release every handle with IndicatorRelease() in OnDeinit().
- Use CopyBuffer() with count checks and ArraySetAsSeries(..., true) before indexing bar 1 / bar 2.
- Evaluate entry signals on closed bars (new bar detection via iTime(_Symbol, PERIOD_CURRENT, 0)) so entries do not repaint or spam on every tick, while managing break-even/trailing stops on live ticks.
- Filter positions strictly by PositionGetTicket(i), PositionSelectByTicket(ticket), PositionGetString(POSITION_SYMBOL) == _Symbol, and PositionGetInteger(POSITION_MAGIC) == InpMagicNumber (loop backward when closing/modifying).
- Check spread in points using SymbolInfoInteger(_Symbol, SYMBOL_SPREAD) <= InpMaxSpreadPoints (never confuse pips and points).
- Respect SymbolInfoInteger(_Symbol, SYMBOL_TRADE_STOPS_LEVEL) before placing or modifying SL/TP/trailing stops.
- Compute pip factor (_Digits == 3 || _Digits == 5 ? 10 * _Point : _Point), normalize prices via NormalizeDouble(price, _Digits), and floor/clamp volume against SYMBOL_VOLUME_MIN, SYMBOL_VOLUME_MAX, SYMBOL_VOLUME_STEP.
- Handle Risk % lot sizing safely using ACCOUNT_BALANCE, SYMBOL_TRADE_TICK_VALUE, SYMBOL_TRADE_TICK_SIZE (guard against zero) and include a Daily Max Loss % guard using HistorySelect/day-start balance or equity.`
      : `Generate MQL4 (.mq4) ONLY and set mq5Code to "".
- Include #property strict, #property copyright "CHINEXHUB", #property version "1.00", #property description.
- Use native MQL4 functions (iMA, iRSI, iMACD, iBands, iStochastic, iATR, iADX, iIchimoku, iSAR, iCCI, OrderSend, OrderSelect, OrderModify, OrderClose, OrderDelete, RefreshRates).
- Filter all orders strictly by OrderSymbol() == Symbol() && OrderMagicNumber() == InpMagicNumber.
- Loop backward (for(int i = OrdersTotal() - 1; i >= 0; i--)) when modifying or closing orders.
- Check MarketInfo(Symbol(), MODE_STOPLEVEL) before placing/modifying SL/TP/trailing stops, and normalize lots against MODE_MINLOT, MODE_MAXLOT, MODE_LOTSTEP.
- Always check return values of OrderSend/OrderModify/OrderClose and print GetLastError() diagnostics on error.
- Use clean input parameters, risk % sizing (guard divide-by-zero), daily max loss % guard, max spread filter in points, new-bar entry detection, trading hours/days, and alerts.`;

  const systemInstruction = `You are a senior quantitative MQL5 and MQL4 Expert Advisor developer.
Generate clean, self-contained, zero-error compilable MetaTrader Expert Advisor source code with standard indentation and readable line breaks (no filler banner comments or verbose prose).
Never use pseudocode, placeholders, or TODO comments, and ensure every brace and semicolon is properly closed.

${platformRules}
- Implement every requested strategy mechanism honestly (Grid spacing, Martingale multiplier capped by MaxOrders, Recovery Zone hedging levels, Break-Even, ATR/Fixed Trailing Stop, Trading Hours/Days filter, Close on Trend Change, Push via SendNotification, Email via SendMail, Sound via PlaySound).
- Never promise guaranteed profits; include practical risk & Strategy Tester reminders in warnings.
- Return valid JSON matching the schema.`;

  const userPrompt =
    mode === "idea"
      ? `Create a complete ${platform.toUpperCase()} Expert Advisor from this trader's idea:

Bot Name Preference: ${botName || "Auto-generate a clean descriptive name"}
Target Platform: ${platform.toUpperCase()} (${platform === "mt5" ? "set mq4Code to empty string" : "set mq5Code to empty string"})

Trader's Idea:
${String(idea || "").trim()}

Design sensible professional defaults for anything unspecified (magic number, spread filter, slippage, safe risk %, new-bar execution, clean SL/TP).`
      : `Create a complete ${platform.toUpperCase()} Expert Advisor strictly implementing this configuration:

Target Platform: ${platform.toUpperCase()} (${platform === "mt5" ? "set mq4Code to empty string" : "set mq5Code to empty string"})

Configuration JSON:
${JSON.stringify(config, null, 2)}

${idea && String(idea).trim() ? `Additional custom notes:\n${String(idea).trim()}` : ""}

Implement EVERY entry signal (AND logic), trend filter, exit signal, SL/TP, trailing stop, strategy type, trading mode (manual = alerts only, no orders), alerts, trading hours, and trading days accurately.`;

  return { systemInstruction, userPrompt };
}

function mergeDualResults(
  mt5Result: GeneratedBotPayload,
  mt4Result: GeneratedBotPayload
): GeneratedBotPayload {
  return {
    botName: mt5Result.botName || mt4Result.botName,
    strategySummary: mt5Result.strategySummary || mt4Result.strategySummary,
    keyRules: mt5Result.keyRules.length > 0 ? mt5Result.keyRules : mt4Result.keyRules,
    mq5Code: mt5Result.mq5Code,
    mq4Code: mt4Result.mq4Code,
    inputNotes: mt5Result.inputNotes.length > 0 ? mt5Result.inputNotes : mt4Result.inputNotes,
    warnings: Array.from(new Set([...mt5Result.warnings, ...mt4Result.warnings])),
  };
}

async function createJsonInteraction<T>(
  ai: GoogleGenAI,
  options: {
    model: string;
    systemInstruction: string;
    input: string;
    thinkingLevel: "minimal" | "low";
    schema: Record<string, unknown>;
    timeoutMs: number;
  }
): Promise<T> {
  const interaction = await withTimeout(
    ai.interactions.create({
      model: options.model,
      system_instruction: options.systemInstruction,
      input: options.input,
      store: false,
      generation_config: { thinking_level: options.thinkingLevel },
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: options.schema,
      },
    }),
    options.timeoutMs,
    `AI request (${options.model})`
  );

  if (interaction.status === "failed") {
    throw makeHttpError("The AI model failed to complete this request. Please try again.", 502, true);
  }

  return parseJsonResponse<T>(extractInteractionText(interaction));
}

async function generateSinglePlatformBot(
  ai: GoogleGenAI,
  params: {
    mode: unknown;
    config: unknown;
    idea: unknown;
    platform: "mt5" | "mt4";
    botName: unknown;
  }
): Promise<GeneratedBotPayload> {
  const { systemInstruction, userPrompt } = buildPlatformPrompt(params);
  const attempts: Array<{ model: string; thinkingLevel: "low"; timeoutMs: number }> = [
    { model: PRIMARY_MODEL, thinkingLevel: "low", timeoutMs: 25000 },
    { model: FALLBACK_MODEL, thinkingLevel: "low", timeoutMs: 25000 },
  ];

  let lastErr: unknown;
  for (const attempt of attempts) {
    try {
      const parsed = await createJsonInteraction<GeneratedBotPayload>(ai, {
        model: attempt.model,
        systemInstruction,
        input: userPrompt,
        thinkingLevel: attempt.thinkingLevel,
        schema: generateBotSchema,
        timeoutMs: attempt.timeoutMs,
      });
      return sanitizeAndValidateBot(parsed, params.platform);
    } catch (err) {
      if (isAuthError(err)) throw err;
      lastErr = err;
      console.warn(`[generateSinglePlatformBot] ${attempt.model} failed:`, (err as Error)?.message);
    }
  }
  throw lastErr;
}

async function runStreamAttempt(
  ai: GoogleGenAI,
  options: {
    model: string;
    systemInstruction: string;
    input: string;
    thinkingLevel: "low";
    timeoutMs: number;
    platform: "mt5" | "mt4";
  },
  onChunk: (chars: number) => void
): Promise<GeneratedBotPayload> {
  const stream = await withTimeout(
    ai.interactions.create({
      model: options.model,
      system_instruction: options.systemInstruction,
      input: options.input,
      store: false,
      stream: true,
      generation_config: { thinking_level: options.thinkingLevel },
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: generateBotSchema,
      },
    }),
    options.timeoutMs,
    `AI stream (${options.model})`
  );

  let fullText = "";
  let lastReported = 0;
  const startedAt = Date.now();

  for await (const event of stream) {
    if (Date.now() - startedAt > options.timeoutMs) {
      throw makeHttpError(
        `AI stream (${options.model}) timed out after ${Math.round(options.timeoutMs / 1000)}s.`,
        504,
        true
      );
    }

    const ev = event as {
      event_type?: string;
      delta?: { type?: string; text?: string };
      error?: { message?: string; code?: string };
      interaction?: {
        status?: string;
        output_text?: string;
        steps?: Array<{ type?: string; content?: Array<{ type?: string; text?: string }> }>;
      };
    };

    if (ev.event_type === "error") {
      const code = ev.error?.code;
      const status = mapStreamErrorCode(code);
      const message =
        ev.error?.message || "The AI service encountered an error while streaming your bot.";
      throw makeHttpError(message, status, status >= 500 || status === 429);
    }

    if (ev.event_type === "step.delta" && ev.delta?.type === "text" && ev.delta.text) {
      fullText += ev.delta.text;
      if (fullText.length - lastReported >= 350) {
        lastReported = fullText.length;
        onChunk(fullText.length);
      }
      continue;
    }

    if (ev.event_type === "interaction.completed") {
      if (ev.interaction?.status === "failed") {
        throw makeHttpError("The AI model failed to generate this bot. Please try again.", 502, true);
      }
      if (!fullText.trim()) {
        fullText = extractInteractionText(ev.interaction);
      }
    }
  }

  onChunk(fullText.length);
  const parsed = parseJsonResponse<GeneratedBotPayload>(fullText);
  return sanitizeAndValidateBot(parsed, options.platform);
}

async function streamSinglePlatformBot(
  ai: GoogleGenAI,
  params: {
    mode: unknown;
    config: unknown;
    idea: unknown;
    platform: "mt5" | "mt4";
    botName: unknown;
  },
  onChunk: (chars: number) => void,
  onStatus?: (message: string) => void
): Promise<GeneratedBotPayload> {
  const { systemInstruction, userPrompt } = buildPlatformPrompt(params);
  let lastErr: unknown;

  // Attempt 1: Fast streaming with primary model
  try {
    return await runStreamAttempt(
      ai,
      {
        model: PRIMARY_MODEL,
        systemInstruction,
        input: userPrompt,
        thinkingLevel: "low",
        timeoutMs: 22000,
        platform: params.platform,
      },
      onChunk
    );
  } catch (err) {
    if (isAuthError(err)) throw err;
    lastErr = err;
    console.warn(`[streamSinglePlatformBot] primary stream failed:`, (err as Error)?.message);
  }

  // Attempt 2: Non-streaming retry on primary model (immune to mid-stream disconnects)
  onStatus?.(`Retrying ${params.platform.toUpperCase()} generation...`);
  try {
    const parsed = await createJsonInteraction<GeneratedBotPayload>(ai, {
      model: PRIMARY_MODEL,
      systemInstruction,
      input: userPrompt,
      thinkingLevel: "low",
      schema: generateBotSchema,
      timeoutMs: 24000,
    });
    return sanitizeAndValidateBot(parsed, params.platform);
  } catch (err) {
    if (isAuthError(err)) throw err;
    lastErr = err;
    console.warn(`[streamSinglePlatformBot] primary retry failed:`, (err as Error)?.message);
  }

  // Attempt 3: Backup model fallback (when primary is spiked/unavailable)
  onStatus?.(`Finalizing ${params.platform.toUpperCase()} with backup model...`);
  try {
    const parsed = await createJsonInteraction<GeneratedBotPayload>(ai, {
      model: FALLBACK_MODEL,
      systemInstruction,
      input: userPrompt,
      thinkingLevel: "low",
      schema: generateBotSchema,
      timeoutMs: 22000,
    });
    return sanitizeAndValidateBot(parsed, params.platform);
  } catch (err) {
    if (isAuthError(err)) throw err;
    lastErr = err;
    console.warn(`[streamSinglePlatformBot] fallback failed:`, (err as Error)?.message);
  }

  throw lastErr;
}

export async function generateBotCode(body: Record<string, unknown>): Promise<GeneratedBotPayload> {
  const { mode, config, idea, platform, botName } = body ?? {};
  const ai = getGeminiClient();

  const targetPlatform: "mt5" | "mt4" | "both" =
    platform === "mt4" || platform === "both" ? platform : "mt5";

  if (targetPlatform === "both") {
    const [mt5Result, mt4Result] = await Promise.all([
      generateSinglePlatformBot(ai, { mode, config, idea, platform: "mt5", botName }),
      generateSinglePlatformBot(ai, { mode, config, idea, platform: "mt4", botName }),
    ]);
    return mergeDualResults(mt5Result, mt4Result);
  }

  return generateSinglePlatformBot(ai, { mode, config, idea, platform: targetPlatform, botName });
}

export async function streamBotCode(
  body: Record<string, unknown>,
  onEvent: (event: StreamEvent) => void
): Promise<GeneratedBotPayload> {
  const { mode, config, idea, platform, botName } = body ?? {};
  const ai = getGeminiClient();

  const targetPlatform: "mt5" | "mt4" | "both" =
    platform === "mt4" || platform === "both" ? platform : "mt5";

  const fmtKb = (chars: number) => `${(chars / 1024).toFixed(1)} KB`;

  if (targetPlatform === "both") {
    let mt5Chars = 0;
    let mt4Chars = 0;
    let lastEmit = 0;
    onEvent({ type: "status", message: "Starting MT5 & MT4 generation in parallel..." });

    const report = () => {
      const now = Date.now();
      if (now - lastEmit < 450) return;
      lastEmit = now;
      const total = mt5Chars + mt4Chars;
      onEvent({
        type: "progress",
        chars: total,
        message: `Writing MT5 (${fmtKb(mt5Chars)}) & MT4 (${fmtKb(mt4Chars)})...`,
      });
    };

    const [mt5Result, mt4Result] = await Promise.all([
      streamSinglePlatformBot(
        ai,
        { mode, config, idea, platform: "mt5", botName },
        (n) => {
          mt5Chars = n;
          report();
        },
        (msg) => onEvent({ type: "status", message: msg })
      ),
      streamSinglePlatformBot(
        ai,
        { mode, config, idea, platform: "mt4", botName },
        (n) => {
          mt4Chars = n;
          report();
        },
        (msg) => onEvent({ type: "status", message: msg })
      ),
    ]);

    return mergeDualResults(mt5Result, mt4Result);
  }

  onEvent({
    type: "status",
    message: `Starting ${targetPlatform.toUpperCase()} code generation...`,
  });

  let lastEmit = 0;
  return streamSinglePlatformBot(
    ai,
    { mode, config, idea, platform: targetPlatform, botName },
    (chars) => {
      const now = Date.now();
      if (now - lastEmit < 450) return;
      lastEmit = now;
      onEvent({
        type: "progress",
        chars,
        message: `Writing ${targetPlatform.toUpperCase()} code... ${fmtKb(chars)}`,
      });
    },
    (msg) => onEvent({ type: "status", message: msg })
  );
}

export async function parseBotIdea(idea: string): Promise<Record<string, unknown>> {
  const ai = getGeminiClient();
  const systemInstruction = `You convert a trader's plain-English forex/crypto/gold bot idea into structured visual builder parameters for a 4-step MT4/MT5 bot configurator.
Use only the allowed enum IDs. Write clear human-readable "rule" descriptions (e.g., "Fast EMA crosses above Slow EMA (Buy) / below (Sell)") and exact parameter strings (e.g., "FastPeriod=9, SlowPeriod=21, Method=EMA, Applied=Close").
If the user mentions no platform, default to "both". If no stop loss is mentioned, pick a sensible default like ATR 1.5x or fixed pips. Provide a brief 1-2 sentence explanation of how you mapped the idea.`;
  const input = `Trader idea:\n${idea.trim()}`;

  const attempts = [PRIMARY_MODEL, FALLBACK_MODEL];
  let lastErr: unknown;
  for (const model of attempts) {
    try {
      return await createJsonInteraction<Record<string, unknown>>(ai, {
        model,
        systemInstruction,
        input,
        thinkingLevel: "minimal",
        schema: parseIdeaSchema,
        timeoutMs: 20000,
      });
    } catch (err) {
      if (isAuthError(err)) throw err;
      lastErr = err;
      console.warn(`[parseBotIdea] ${model} failed:`, (err as Error)?.message);
    }
  }
  throw lastErr;
}

async function refineSinglePlatformBot(
  ai: GoogleGenAI,
  params: {
    botName: unknown;
    platform: "mt5" | "mt4";
    code: string;
    instruction: string;
  }
): Promise<GeneratedBotPayload> {
  const { botName, platform, code, instruction } = params;
  const systemInstruction = `You are a senior ${platform.toUpperCase()} engineer updating an existing Expert Advisor.
Apply the requested modification cleanly while preserving existing working logic, inputs, magic number filtering, stop-level checks, volume/price normalization, and handle cleanup.
Populate ${platform === "mt5" ? "mq5Code" : "mq4Code"} with the complete updated source and set ${platform === "mt5" ? "mq4Code" : "mq5Code"} to "".
Keep readable indentation and line breaks, and summarize the exact changes made in strategySummary and keyRules.`;
  const input = `Bot Name: ${botName}
Target Platform: ${platform.toUpperCase()}

Requested Change:
${instruction}

Existing ${platform.toUpperCase()} Code:
${code}`;

  const attempts = [PRIMARY_MODEL, FALLBACK_MODEL];
  let lastErr: unknown;
  for (const model of attempts) {
    try {
      const parsed = await createJsonInteraction<GeneratedBotPayload>(ai, {
        model,
        systemInstruction,
        input,
        thinkingLevel: "low",
        schema: generateBotSchema,
        timeoutMs: 25000,
      });
      return sanitizeAndValidateBot(parsed, platform);
    } catch (err) {
      if (isAuthError(err)) throw err;
      lastErr = err;
      console.warn(`[refineSinglePlatformBot] ${model} failed:`, (err as Error)?.message);
    }
  }
  throw lastErr;
}

export async function refineBotCode(body: Record<string, unknown>): Promise<GeneratedBotPayload> {
  const { botName, platform, mq5Code, mq4Code, instruction } = body ?? {};
  const ai = getGeminiClient();
  const cleanInstruction = String(instruction || "").trim();
  const hasMq5 = typeof mq5Code === "string" && mq5Code.trim().length > 0;
  const hasMq4 = typeof mq4Code === "string" && mq4Code.trim().length > 0;

  if (hasMq5 && hasMq4) {
    const [mt5Result, mt4Result] = await Promise.all([
      refineSinglePlatformBot(ai, { botName, platform: "mt5", code: mq5Code, instruction: cleanInstruction }),
      refineSinglePlatformBot(ai, { botName, platform: "mt4", code: mq4Code, instruction: cleanInstruction }),
    ]);

    return mergeDualResults(mt5Result, mt4Result);
  }

  const target: "mt5" | "mt4" = hasMq4 && !hasMq5 ? "mt4" : platform === "mt4" ? "mt4" : "mt5";
  const existingCode = target === "mt5" ? (hasMq5 ? mq5Code : "(none)") : hasMq4 ? mq4Code : "(none)";
  return refineSinglePlatformBot(ai, {
    botName,
    platform: target,
    code: String(existingCode),
    instruction: cleanInstruction,
  });
}

export type ServerlessReq = {
  method?: string;
  body?: unknown;
  headers?: Record<string, string | string[] | undefined>;
};

export type ServerlessRes = {
  statusCode?: number;
  status: (code: number) => ServerlessRes;
  json: (data: unknown) => void;
  setHeader?: (name: string, value: string) => void;
  flushHeaders?: () => void;
  write?: (chunk: string) => boolean | void;
  end?: (chunk?: string) => void;
};

export function parseRequestBody(raw: unknown): Record<string, unknown> {
  if (!raw) return {};
  if (typeof raw === "string") {
    try {
      return JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  return typeof raw === "object" ? (raw as Record<string, unknown>) : {};
}
