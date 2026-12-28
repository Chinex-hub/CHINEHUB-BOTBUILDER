import { GoogleGenAI } from "@google/genai";

const MODEL_NAME = "gemini-helium";

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    const err = new Error(
      "GEMINI_API_KEY is not configured on the server. Add it in your hosting Environment Variables and redeploy."
    ) as Error & { status?: number };
    err.status = 500;
    throw err;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

export function extractApiError(err: unknown): { status: number; message: string } {
  const e = err as { status?: number; message?: string; code?: number };
  const rawMessage = e?.message || "Unexpected server error while generating trading bot code.";

  if (/API_KEY_INVALID|PERMISSION_DENIED/i.test(rawMessage) || e?.status === 401 || e?.status === 403) {
    return {
      status: 403,
      message: "Gemini API key is missing or invalid. Please check GEMINI_API_KEY in Environment Variables / Secrets.",
    };
  }
  if (/RESOURCE_EXHAUSTED/i.test(rawMessage) || e?.status === 429) {
    return {
      status: 429,
      message: "Rate limit or quota reached for the Gemini API. Please try again in a moment.",
    };
  }
  return {
    status: typeof e?.status === "number" && e.status >= 400 && e.status < 600 ? e.status : 500,
    message: rawMessage,
  };
}

function parseJsonResponse<T>(text: string | undefined): T {
  if (!text) {
    throw new Error("The AI model returned an empty response. Please try again.");
  }
  const trimmed = text.trim();
  const unwrapped = trimmed.startsWith("```")
    ? trimmed.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "")
    : trimmed;
  return JSON.parse(unwrapped) as T;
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
- Include #property copyright, #property version "1.00", #property description, and #include <Trade\\Trade.mqh>.
- Instantiate CTrade trade; configure trade.SetExpertMagicNumber(InpMagicNumber) and trade.SetDeviationInPoints(InpSlippage) inside OnInit().
- Expose clean input parameters prefixed with Inp (lot size / risk %, magic number, max spread, SL/TP, trailing stop, indicator periods, trading hours/days, alerts).
- Create indicator handles (iMA, iRSI, iMACD, iBands, iStochastic, iATR, iADX, iIchimoku, iSAR, iCCI) in OnInit(), validate against INVALID_HANDLE, release with IndicatorRelease() in OnDeinit().
- Use CopyBuffer() with count checks and ArraySetAsSeries(..., true) where indexing bar 1 / bar 2.
- Evaluate entry signals on closed bars (new bar detection via iTime(_Symbol, PERIOD_CURRENT, 0)).
- Compute pip factor (_Digits == 3 || _Digits == 5 ? 10 * _Point : _Point), normalize prices via NormalizeDouble(price, _Digits), normalize volume against SYMBOL_VOLUME_MIN, SYMBOL_VOLUME_MAX, SYMBOL_VOLUME_STEP.
- Handle Risk % lot sizing safely using ACCOUNT_BALANCE, SYMBOL_TRADE_TICK_VALUE, SYMBOL_TRADE_TICK_SIZE (guard divide-by-zero).`
      : `Generate MQL4 (.mq4) ONLY and set mq5Code to "".
- Include #property strict, #property copyright, #property version "1.00", #property description.
- Use native MQL4 functions (iMA, iRSI, iMACD, iBands, iStochastic, iATR, iADX, iIchimoku, iSAR, iCCI, OrderSend, OrderSelect, OrderModify, OrderClose, OrderDelete, RefreshRates).
- Filter all orders strictly by Symbol() and InpMagicNumber.
- Loop backward (for int i = OrdersTotal() - 1; i >= 0; i--) when modifying or closing orders.
- Always check return values of OrderSend/OrderModify/OrderClose and print helpful diagnostics on error.
- Use clean input parameters, risk controls, new-bar detection, trading hours/days, and alerts.`;

  const systemInstruction = `You are a senior quantitative MQL5 and MQL4 Expert Advisor developer.
Generate clean, self-contained, compilable MetaTrader Expert Advisor source code.
Keep code compact and idiomatic (no banner comments or verbose repetition) so it generates fast while staying complete and working — never use pseudocode, placeholders, or TODO comments.

${platformRules}
- Implement every requested strategy mechanism honestly (Grid spacing, Martingale multiplier capped by MaxOrders, Recovery Zone hedging levels, Break-Even, ATR/Fixed Trailing Stop, Trading Hours/Days filter, Close on Trend Change, Push via SendNotification, Email via SendMail, Sound via PlaySound).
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

  const interaction = await ai.interactions.create({
    model: MODEL_NAME,
    system_instruction: systemInstruction,
    input: userPrompt,
    store: false,
    generation_config: { thinking_level: "minimal" },
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: generateBotSchema,
    },
  });

  return parseJsonResponse<GeneratedBotPayload>(interaction.output_text);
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
  onChunk: (chars: number) => void
): Promise<GeneratedBotPayload> {
  const { systemInstruction, userPrompt } = buildPlatformPrompt(params);

  const stream = await ai.interactions.create({
    model: MODEL_NAME,
    system_instruction: systemInstruction,
    input: userPrompt,
    store: false,
    stream: true,
    generation_config: { thinking_level: "minimal" },
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: generateBotSchema,
    },
  });

  let fullText = "";
  let lastReported = 0;

  for await (const event of stream) {
    if (event.event_type === "step.delta" && event.delta.type === "text" && event.delta.text) {
      fullText += event.delta.text;
      if (fullText.length - lastReported >= 350) {
        lastReported = fullText.length;
        onChunk(fullText.length);
      }
    }
  }

  onChunk(fullText.length);
  return parseJsonResponse<GeneratedBotPayload>(fullText);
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
      streamSinglePlatformBot(ai, { mode, config, idea, platform: "mt5", botName }, (n) => {
        mt5Chars = n;
        report();
      }),
      streamSinglePlatformBot(ai, { mode, config, idea, platform: "mt4", botName }, (n) => {
        mt4Chars = n;
        report();
      }),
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
    }
  );
}

export async function parseBotIdea(idea: string): Promise<Record<string, unknown>> {
  const ai = getGeminiClient();

  const interaction = await ai.interactions.create({
    model: MODEL_NAME,
    system_instruction: `You convert a trader's plain-English forex/crypto/gold bot idea into structured visual builder parameters for a 4-step MT4/MT5 bot configurator.
Use only the allowed enum IDs. Write clear human-readable "rule" descriptions (e.g., "Fast EMA crosses above Slow EMA (Buy) / below (Sell)") and exact parameter strings (e.g., "FastPeriod=9, SlowPeriod=21, Method=EMA, Applied=Close").
If the user mentions no platform, default to "both". If no stop loss is mentioned, pick a sensible default like ATR 1.5x or fixed pips. Provide a brief 1-2 sentence explanation of how you mapped the idea.`,
    input: `Trader idea:\n${idea.trim()}`,
    store: false,
    generation_config: { thinking_level: "minimal" },
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: parseIdeaSchema,
    },
  });

  return parseJsonResponse<Record<string, unknown>>(interaction.output_text);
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
  const interaction = await ai.interactions.create({
    model: MODEL_NAME,
    system_instruction: `You are a senior ${platform.toUpperCase()} engineer updating an existing Expert Advisor.
Apply the requested modification cleanly while preserving existing working logic, inputs, magic number filtering, normalization, and handle cleanup.
Populate ${platform === "mt5" ? "mq5Code" : "mq4Code"} with the complete updated source and set ${platform === "mt5" ? "mq4Code" : "mq5Code"} to "".
Keep code concise and summarize the exact changes made in strategySummary and keyRules.`,
    input: `Bot Name: ${botName}
Target Platform: ${platform.toUpperCase()}

Requested Change:
${instruction}

Existing ${platform.toUpperCase()} Code:
${code}`,
    store: false,
    generation_config: { thinking_level: "minimal" },
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: generateBotSchema,
    },
  });

  return parseJsonResponse<GeneratedBotPayload>(interaction.output_text);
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
