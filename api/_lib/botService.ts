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
        "scalping-m1",
        "trendline-micro-scalping",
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
    basketProfitEnabled: { type: "boolean" },
    basketProfitTargetType: { type: "string", enum: ["usd", "percent"] },
    basketProfitTarget: { type: "number" },
    basketCloseAll: { type: "boolean" },
    basketCloseOnOppositeMomentum: { type: "boolean" },
    basketCooldownSeconds: { type: "integer" },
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
    "basketProfitEnabled",
    "basketProfitTargetType",
    "basketProfitTarget",
    "basketCloseAll",
    "basketCloseOnOppositeMomentum",
    "basketCooldownSeconds",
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
- ALWAYS implement the dedicated Basket Profit Management system with these exact inputs:
  * InpEnableBasketProfit (bool, default from basketProfitEnabled)
  * InpBasketTargetType (int: 0=Fixed USD, 1=Percentage of Account Balance, default from basketProfitTargetType)
  * InpBasketProfitTarget (double > 0, default from basketProfitTarget)
  * InpBasketCloseAll (bool, default from basketCloseAll)
  * InpBasketCloseOpposite (bool, default from basketCloseOnOppositeMomentum)
  * InpBasketCooldownSeconds (int >= 0, default from basketCooldownSeconds)
  Calculate combined floating net profit for all positions strictly belonging to this EA's magic number and symbol, including swaps AND commissions where available (MT5: POSITION_PROFIT + POSITION_SWAP + HistorySelectByPosition DEAL_COMMISSION/DEAL_FEE; MT4: OrderProfit() + OrderSwap() + OrderCommission()).
  Detect MT5 account margin mode (ACCOUNT_MARGIN_MODE != ACCOUNT_MARGIN_MODE_RETAIL_HEDGING = netting) and support both hedging and netting accounts safely.
  When InpEnableBasketProfit is true and target is reached (USD directly or % of account balance), lock new entries with a global bool g_basketClosing flag until closure completes, close all qualifying positions if InpBasketCloseAll is true (or only the highest-profit position on hedging accounts when false; always close the netted position on netting accounts), then start a cooldown timer (TimeCurrent() + InpBasketCooldownSeconds) before allowing any new entry.
  When InpBasketCloseOpposite is true and a completed candle confirms opposite momentum/reversal against open basket positions, trigger the same locked basket closure routine.
  ALWAYS preserve individual Stop Loss protection on every position.
- For scalping-m1: DO NOT enter on a simple MA crossover. Require EMA 20/50 alignment and slope, RSI 14 momentum range, ATR 14 min/max liquidity & spike guard, Support/Resistance proximity buffer, choppy market filter, spread filter, and completed candlestick pattern confirmation on closed bar 1.
- For trendline-micro-scalping: Build valid descending (swing highs) and ascending (swing lows) trendlines, require a completed breakout candle close beyond the line, track a retest state machine waiting for price to return to the broken line, require FVG/rejection/demand-supply confirmation + completed confirmation candle close, and implement multi-factor reversal detection (liquidity sweep, false breakout, engulfing/pin bar, BOS/CHOCH, FVG reversal confirmation) requiring >= 2 confirmations (never a single candle).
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

Implement EVERY entry signal (AND logic), trend filter, exit signal, SL/TP, trailing stop, full Basket Profit Management (InpEnableBasketProfit, InpBasketTargetType, InpBasketProfitTarget, InpBasketCloseAll, InpBasketCloseOpposite, InpBasketCooldownSeconds), strategy type, trading mode (manual = alerts only, no orders), alerts, trading hours, and trading days accurately.`;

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

// =====================================================================
// Verified Deterministic MQL5 / MQL4 Generators for Built-in Strategies
// (Scalping (M1) & Trendline Breakout & Retest (M1))
// =====================================================================

interface NormalizedCommonCfg {
  botName: string;
  lotMode: "fixed" | "risk-percent" | "balance-ratio";
  lotValue: number;
  maxOrders: number;
  magicNumber: number;
  maxSpreadPoints: number;
  slippagePoints: number;
  stopLossType: "none" | "fixed-pips" | "atr" | "candle-hl" | "swing-hl";
  stopLossValue: number;
  takeProfitType: "none" | "fixed-pips" | "rr-ratio" | "atr" | "opposite-signal";
  takeProfitValue: number;
  trailingType: "none" | "fixed-pips" | "step-trailing" | "atr" | "break-even";
  trailingValue: number;
  basketProfitEnabled: boolean;
  basketProfitTargetType: "usd" | "percent";
  basketProfitTarget: number;
  basketCloseAll: boolean;
  basketCloseOnOppositeMomentum: boolean;
  basketCooldownSeconds: number;
  authorizedOrders: "all" | "buy" | "sell";
  tradingMode: "automatic" | "manual";
  mobileAlert: boolean;
  emailAlert: boolean;
  soundAlert: boolean;
  startHour: string;
  endHour: string;
  startDay: string;
  endDay: string;
}

function dayNameToDow(name: string): number {
  const map: Record<string, number> = {
    Sunday: 0,
    Monday: 1,
    Tuesday: 2,
    Wednesday: 3,
    Thursday: 4,
    Friday: 5,
    Saturday: 6,
  };
  return map[name] ?? -1;
}

function parseHhMm(raw: string): { valid: boolean; h: number; m: number } {
  const match = String(raw || "").trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return { valid: false, h: 0, m: 0 };
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return { valid: false, h: 0, m: 0 };
  return { valid: true, h, m };
}

function cleanEaName(raw: unknown, fallback: string): string {
  const s = String(raw || "").trim().replace(/[^A-Za-z0-9_]/g, "_").replace(/_+/g, "_");
  return s || fallback;
}

function readCommonCfg(cfg: Record<string, unknown>, fallbackName: string): NormalizedCommonCfg {
  const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);
  const str = (v: unknown, d = "") => (typeof v === "string" ? v : d);
  const lotMode =
    cfg.lotMode === "fixed" || cfg.lotMode === "balance-ratio" ? cfg.lotMode : "risk-percent";
  const slType =
    cfg.stopLossType === "none" ||
    cfg.stopLossType === "fixed-pips" ||
    cfg.stopLossType === "candle-hl" ||
    cfg.stopLossType === "swing-hl"
      ? cfg.stopLossType
      : "atr";
  const tpType =
    cfg.takeProfitType === "none" ||
    cfg.takeProfitType === "fixed-pips" ||
    cfg.takeProfitType === "atr" ||
    cfg.takeProfitType === "opposite-signal"
      ? cfg.takeProfitType
      : "rr-ratio";
  const trType =
    cfg.trailingType === "fixed-pips" ||
    cfg.trailingType === "step-trailing" ||
    cfg.trailingType === "atr" ||
    cfg.trailingType === "break-even"
      ? cfg.trailingType
      : "none";
  const auth =
    cfg.authorizedOrders === "buy" || cfg.authorizedOrders === "sell" ? cfg.authorizedOrders : "all";
  return {
    botName: cleanEaName(cfg.botName, fallbackName),
    lotMode,
    lotValue: Math.max(0.01, num(cfg.lotValue, 1.0)),
    maxOrders: Math.max(1, Math.round(num(cfg.maxOrders, 1))),
    magicNumber: Math.max(1, Math.round(num(cfg.magicNumber, 202601))),
    maxSpreadPoints: Math.max(0, Math.round(num(cfg.maxSpreadPoints, 25))),
    slippagePoints: Math.max(0, Math.round(num(cfg.slippagePoints, 10))),
    stopLossType: slType,
    stopLossValue: Math.max(0.1, num(cfg.stopLossValue, 1.5)),
    takeProfitType: tpType,
    takeProfitValue: Math.max(0.1, num(cfg.takeProfitValue, 2.0)),
    trailingType: trType,
    trailingValue: Math.max(0.5, num(cfg.trailingValue, 20)),
    basketProfitEnabled: Boolean(cfg.basketProfitEnabled),
    basketProfitTargetType: cfg.basketProfitTargetType === "percent" ? "percent" : "usd",
    basketProfitTarget: (() => {
      const isPct = cfg.basketProfitTargetType === "percent";
      const raw = num(cfg.basketProfitTarget, isPct ? 1.0 : 15);
      return Math.min(isPct ? 100 : 1000000, Math.max(0.05, raw));
    })(),
    basketCloseAll: cfg.basketCloseAll !== false,
    basketCloseOnOppositeMomentum: Boolean(cfg.basketCloseOnOppositeMomentum),
    basketCooldownSeconds: Math.min(86400, Math.max(0, Math.round(num(cfg.basketCooldownSeconds, 60)))),
    authorizedOrders: auth,
    tradingMode: cfg.tradingMode === "manual" ? "manual" : "automatic",
    mobileAlert: Boolean(cfg.mobileAlert),
    emailAlert: Boolean(cfg.emailAlert),
    soundAlert: Boolean(cfg.soundAlert),
    startHour: str(cfg.startHour),
    endHour: str(cfg.endHour),
    startDay: str(cfg.startDay),
    endDay: str(cfg.endDay),
  };
}

function mqlLotModeEnum(mode: NormalizedCommonCfg["lotMode"]): string {
  if (mode === "fixed") return "0";
  if (mode === "balance-ratio") return "2";
  return "1";
}

function mqlSlModeEnum(mode: NormalizedCommonCfg["stopLossType"]): string {
  if (mode === "none") return "0";
  if (mode === "fixed-pips") return "1";
  if (mode === "candle-hl") return "3";
  if (mode === "swing-hl") return "4";
  return "2"; // atr
}

function mqlTpModeEnum(mode: NormalizedCommonCfg["takeProfitType"]): string {
  if (mode === "none") return "0";
  if (mode === "fixed-pips") return "1";
  if (mode === "atr") return "3";
  if (mode === "opposite-signal") return "4";
  return "2"; // rr-ratio
}

function mqlTrailModeEnum(mode: NormalizedCommonCfg["trailingType"]): string {
  if (mode === "fixed-pips") return "1";
  if (mode === "step-trailing") return "2";
  if (mode === "atr") return "3";
  if (mode === "break-even") return "4";
  return "0";
}

function mqlDirEnum(dir: NormalizedCommonCfg["authorizedOrders"]): string {
  if (dir === "buy") return "1";
  if (dir === "sell") return "2";
  return "0";
}

function shouldUseDeterministicStrategy(body: Record<string, unknown>): boolean {
  if (body.mode === "idea") return false;
  const cfg = (body.config && typeof body.config === "object"
    ? body.config
    : {}) as Record<string, unknown>;
  const strategyType = cfg.strategyType;
  if (strategyType !== "scalping-m1" && strategyType !== "trendline-micro-scalping") {
    return false;
  }
  const hasEntry = Array.isArray(cfg.entrySignals) && cfg.entrySignals.length > 0;
  const hasTrend = Array.isArray(cfg.trendFilters) && cfg.trendFilters.length > 0;
  const hasExit = Array.isArray(cfg.exitSignals) && cfg.exitSignals.length > 0;
  const extraIdea = String(body.idea || cfg.customIdeaNotes || "").trim().length > 0;
  return !hasEntry && !hasTrend && !hasExit && !extraIdea;
}

function renderBasketInputsMql5(c: NormalizedCommonCfg): string {
  const targetTypeEnum = c.basketProfitTargetType === "percent" ? "1" : "0";
  return `input group "=== Basket Profit Management ==="
input bool   InpEnableBasketProfit       = ${c.basketProfitEnabled ? "true" : "false"}; // Enable Basket Profit Management
input int    InpBasketTargetType         = ${targetTypeEnum}; // 0=Fixed USD, 1=Percentage (%)
input double InpBasketProfitTarget       = ${c.basketProfitTarget}; // Target profit ($ or %)
input bool   InpBasketCloseAll           = ${c.basketCloseAll ? "true" : "false"}; // true=Close all, false=Close best (hedging)
input bool   InpBasketCloseOpposite      = ${c.basketCloseOnOppositeMomentum ? "true" : "false"}; // Close basket on opposite momentum
input int    InpBasketCooldownSeconds    = ${c.basketCooldownSeconds}; // Cooldown seconds after basket closes`;
}

function renderBasketInputsMql4(c: NormalizedCommonCfg): string {
  const targetTypeEnum = c.basketProfitTargetType === "percent" ? "1" : "0";
  return `input bool   InpEnableBasketProfit       = ${c.basketProfitEnabled ? "true" : "false"}; // Enable Basket Profit Management
input int    InpBasketTargetType         = ${targetTypeEnum}; // 0=Fixed USD, 1=Percentage (%)
input double InpBasketProfitTarget       = ${c.basketProfitTarget}; // Target profit ($ or %)
input bool   InpBasketCloseAll           = ${c.basketCloseAll ? "true" : "false"}; // true=Close all, false=Close best
input bool   InpBasketCloseOpposite      = ${c.basketCloseOnOppositeMomentum ? "true" : "false"}; // Close basket on opposite momentum
input int    InpBasketCooldownSeconds    = ${c.basketCooldownSeconds}; // Cooldown seconds after basket closes`;
}

function renderBasketHelpersMql5(): string {
  return `double GetPositionCommission(ulong positionId)
{
   double comm = 0.0;
   if(positionId == 0) return 0.0;
   if(HistorySelectByPosition(positionId))
   {
      int deals = HistoryDealsTotal();
      for(int d = 0; d < deals; d++)
      {
         ulong dealTicket = HistoryDealGetTicket(d);
         if(dealTicket == 0) continue;
         comm += HistoryDealGetDouble(dealTicket, DEAL_COMMISSION) + HistoryDealGetDouble(dealTicket, DEAL_FEE);
      }
   }
   return comm;
}

double GetBasketTargetMoney()
{
   if(InpBasketProfitTarget <= 0.0) return 0.0;
   if(InpBasketTargetType == 1)
   {
      double balance = AccountInfoDouble(ACCOUNT_BALANCE);
      if(balance <= 0.0) return 0.0;
      return balance * (InpBasketProfitTarget / 100.0);
   }
   return InpBasketProfitTarget;
}

bool IsBasketAccountNetting()
{
   ENUM_ACCOUNT_MARGIN_MODE mode = (ENUM_ACCOUNT_MARGIN_MODE)AccountInfoInteger(ACCOUNT_MARGIN_MODE);
   return (mode != ACCOUNT_MARGIN_MODE_RETAIL_HEDGING);
}

bool IsBasketCooldownActive()
{
   if(g_basketClosing) return true;
   if(InpBasketCooldownSeconds > 0 && g_basketCooldownUntil > 0 && TimeCurrent() < g_basketCooldownUntil)
      return true;
   return false;
}

void GetBasketStats(int &openCountOut, int &buyCountOut, int &sellCountOut, double &netProfitOut, ulong &bestTicketOut, double &bestProfitOut)
{
   openCountOut = 0;
   buyCountOut = 0;
   sellCountOut = 0;
   netProfitOut = 0.0;
   bestTicketOut = 0;
   bestProfitOut = -1e18;

   for(int i = PositionsTotal() - 1; i >= 0; i--)
   {
      ulong ticket = PositionGetTicket(i);
      if(ticket == 0 || !PositionSelectByTicket(ticket)) continue;
      if(PositionGetString(POSITION_SYMBOL) != _Symbol) continue;
      if(PositionGetInteger(POSITION_MAGIC) != InpMagicNumber) continue;

      long ptype = PositionGetInteger(POSITION_TYPE);
      ulong posId = (ulong)PositionGetInteger(POSITION_IDENTIFIER);
      double netP = PositionGetDouble(POSITION_PROFIT) + PositionGetDouble(POSITION_SWAP) + GetPositionCommission(posId);

      netProfitOut += netP;
      openCountOut++;
      if(ptype == POSITION_TYPE_BUY) buyCountOut++;
      else if(ptype == POSITION_TYPE_SELL) sellCountOut++;

      if(netP > bestProfitOut)
      {
         bestProfitOut = netP;
         bestTicketOut = ticket;
      }
   }
}

bool CloseBasketPositions(string reason, double triggerProfit)
{
   if(!InpAutoTrade) return false;
   g_basketClosing = true;
   bool isNetting = IsBasketAccountNetting();
   int closedCount = 0;
   int remaining = 0;

   if(isNetting)
   {
      for(int i = PositionsTotal() - 1; i >= 0; i--)
      {
         ulong ticket = PositionGetTicket(i);
         if(ticket == 0 || !PositionSelectByTicket(ticket)) continue;
         if(PositionGetString(POSITION_SYMBOL) != _Symbol) continue;
         if(PositionGetInteger(POSITION_MAGIC) != InpMagicNumber) continue;
         if(trade.PositionClose(_Symbol))
            closedCount++;
         else
         {
            remaining++;
            Print("Basket close (netting) failed err=", GetLastError());
         }
      }
   }
   else if(InpBasketCloseAll)
   {
      for(int i = PositionsTotal() - 1; i >= 0; i--)
      {
         ulong ticket = PositionGetTicket(i);
         if(ticket == 0 || !PositionSelectByTicket(ticket)) continue;
         if(PositionGetString(POSITION_SYMBOL) != _Symbol) continue;
         if(PositionGetInteger(POSITION_MAGIC) != InpMagicNumber) continue;
         if(trade.PositionClose(ticket))
            closedCount++;
         else
         {
            remaining++;
            Print("Basket close failed ticket=", ticket, " err=", GetLastError());
         }
      }
   }
   else
   {
      int oc = 0, bc = 0, sc = 0;
      double np = 0.0, bp = 0.0;
      ulong bestTk = 0;
      GetBasketStats(oc, bc, sc, np, bestTk, bp);
      if(bestTk > 0)
      {
         if(trade.PositionClose(bestTk))
            closedCount++;
         else
         {
            remaining++;
            Print("Single basket position close failed ticket=", bestTk, " err=", GetLastError());
         }
      }
   }

   if(remaining == 0)
   {
      g_basketClosing = false;
      if(InpBasketCooldownSeconds > 0)
         g_basketCooldownUntil = TimeCurrent() + (datetime)MathMax(0, InpBasketCooldownSeconds);
      if(closedCount > 0)
         EmitAlert(StringFormat("BASKET CLOSED (%s) %s | Closed=%d | Net=%.2f | Cooldown=%ds", reason, _Symbol, closedCount, triggerProfit, MathMax(0, InpBasketCooldownSeconds)));
   }
   return true;
}

bool ManageBasketProfit()
{
   if(!InpEnableBasketProfit || !InpAutoTrade) return false;
   if(g_basketClosing)
   {
      int oc = 0, bc = 0, sc = 0;
      double np = 0.0, bp = 0.0;
      ulong bestTk = 0;
      GetBasketStats(oc, bc, sc, np, bestTk, bp);
      if(oc == 0)
      {
         g_basketClosing = false;
         if(InpBasketCooldownSeconds > 0)
            g_basketCooldownUntil = TimeCurrent() + (datetime)MathMax(0, InpBasketCooldownSeconds);
         return true;
      }
      return CloseBasketPositions("RetryFinish", np);
   }

   double targetMoney = GetBasketTargetMoney();
   if(targetMoney <= 0.0) return false;

   int openCount = 0, buyCount = 0, sellCount = 0;
   double netProfit = 0.0, bestProfit = 0.0;
   ulong bestTicket = 0;
   GetBasketStats(openCount, buyCount, sellCount, netProfit, bestTicket, bestProfit);

   if(openCount > 0 && netProfit >= targetMoney)
   {
      string label = (InpBasketTargetType == 1) ? StringFormat("Target %.2f%%", InpBasketProfitTarget) : StringFormat("Target %.2f", targetMoney);
      return CloseBasketPositions(label, netProfit);
   }
   return false;
}`;
}

function renderBasketHelpersMql4(): string {
  return `double GetBasketTargetMoney()
{
   if(InpBasketProfitTarget <= 0.0) return 0.0;
   if(InpBasketTargetType == 1)
   {
      double balance = AccountBalance();
      if(balance <= 0.0) return 0.0;
      return balance * (InpBasketProfitTarget / 100.0);
   }
   return InpBasketProfitTarget;
}

bool IsBasketCooldownActive()
{
   if(g_basketClosing) return true;
   if(InpBasketCooldownSeconds > 0 && g_basketCooldownUntil > 0 && TimeCurrent() < g_basketCooldownUntil)
      return true;
   return false;
}

void GetBasketStats(int &openCountOut, int &buyCountOut, int &sellCountOut, double &netProfitOut, int &bestTicketOut, double &bestProfitOut)
{
   openCountOut = 0;
   buyCountOut = 0;
   sellCountOut = 0;
   netProfitOut = 0.0;
   bestTicketOut = -1;
   bestProfitOut = -1e18;

   for(int i = OrdersTotal() - 1; i >= 0; i--)
   {
      if(!OrderSelect(i, SELECT_BY_POS, MODE_TRADES)) continue;
      if(OrderSymbol() != Symbol() || OrderMagicNumber() != InpMagicNumber) continue;
      int otype = OrderType();
      if(otype != OP_BUY && otype != OP_SELL) continue;

      double netP = OrderProfit() + OrderSwap() + OrderCommission();
      netProfitOut += netP;
      openCountOut++;
      if(otype == OP_BUY) buyCountOut++;
      else if(otype == OP_SELL) sellCountOut++;

      if(netP > bestProfitOut)
      {
         bestProfitOut = netP;
         bestTicketOut = OrderTicket();
      }
   }
}

bool CloseBasketPositions(string reason, double triggerProfit)
{
   if(!InpAutoTrade) return false;
   g_basketClosing = true;
   int closedCount = 0;
   int remaining = 0;

   if(InpBasketCloseAll)
   {
      for(int i = OrdersTotal() - 1; i >= 0; i--)
      {
         if(!OrderSelect(i, SELECT_BY_POS, MODE_TRADES)) continue;
         if(OrderSymbol() != Symbol() || OrderMagicNumber() != InpMagicNumber) continue;
         int otype = OrderType();
         if(otype != OP_BUY && otype != OP_SELL) continue;
         RefreshRates();
         double closePrice = (otype == OP_BUY) ? Bid : Ask;
         if(OrderClose(OrderTicket(), OrderLots(), closePrice, InpSlippagePoints, clrGold))
            closedCount++;
         else
         {
            remaining++;
            Print("Basket close failed ticket=", OrderTicket(), " err=", GetLastError());
         }
      }
   }
   else
   {
      int oc = 0, bc = 0, sc = 0, bestTk = -1;
      double np = 0.0, bp = 0.0;
      GetBasketStats(oc, bc, sc, np, bestTk, bp);
      if(bestTk > 0 && OrderSelect(bestTk, SELECT_BY_TICKET))
      {
         int otype = OrderType();
         RefreshRates();
         double closePrice = (otype == OP_BUY) ? Bid : Ask;
         if(OrderClose(bestTk, OrderLots(), closePrice, InpSlippagePoints, clrGold))
            closedCount++;
         else
         {
            remaining++;
            Print("Single basket close failed ticket=", bestTk, " err=", GetLastError());
         }
      }
   }

   if(remaining == 0)
   {
      g_basketClosing = false;
      if(InpBasketCooldownSeconds > 0)
         g_basketCooldownUntil = TimeCurrent() + (datetime)MathMax(0, InpBasketCooldownSeconds);
      if(closedCount > 0)
         EmitAlert(StringFormat("BASKET CLOSED (%s) %s | Closed=%d | Net=%.2f | Cooldown=%ds", reason, Symbol(), closedCount, triggerProfit, MathMax(0, InpBasketCooldownSeconds)));
   }
   return true;
}

bool ManageBasketProfit()
{
   if(!InpEnableBasketProfit || !InpAutoTrade) return false;
   if(g_basketClosing)
   {
      int oc = 0, bc = 0, sc = 0, bestTk = -1;
      double np = 0.0, bp = 0.0;
      GetBasketStats(oc, bc, sc, np, bestTk, bp);
      if(oc == 0)
      {
         g_basketClosing = false;
         if(InpBasketCooldownSeconds > 0)
            g_basketCooldownUntil = TimeCurrent() + (datetime)MathMax(0, InpBasketCooldownSeconds);
         return true;
      }
      return CloseBasketPositions("RetryFinish", np);
   }

   double targetMoney = GetBasketTargetMoney();
   if(targetMoney <= 0.0) return false;

   int openCount = 0, buyCount = 0, sellCount = 0, bestTicket = -1;
   double netProfit = 0.0, bestProfit = 0.0;
   GetBasketStats(openCount, buyCount, sellCount, netProfit, bestTicket, bestProfit);

   if(openCount > 0 && netProfit >= targetMoney)
   {
      string label = (InpBasketTargetType == 1) ? StringFormat("Target %.2f%%", InpBasketProfitTarget) : StringFormat("Target %.2f", targetMoney);
      return CloseBasketPositions(label, netProfit);
   }
   return false;
}`;
}

function buildScalpingMql5(c: NormalizedCommonCfg, s: Record<string, unknown>): string {
  const tf = s.timeframe === "M5" ? "PERIOD_M5" : "PERIOD_M1";
  const emaFast = Math.max(5, Math.round(Number(s.emaFastPeriod) || 20));
  const emaSlow = Math.max(emaFast + 1, Math.round(Number(s.emaSlowPeriod) || 50));
  const rsiPeriod = Math.max(5, Math.round(Number(s.rsiPeriod) || 14));
  const rsiBuyMin = Number(s.rsiBuyMin) || 52;
  const rsiBuyMax = Number(s.rsiBuyMax) || 72;
  const rsiSellMin = Number(s.rsiSellMin) || 28;
  const rsiSellMax = Number(s.rsiSellMax) || 48;
  const atrPeriod = Math.max(5, Math.round(Number(s.atrPeriod) || 14));
  const minAtrPts = Math.max(0, Math.round(Number(s.minAtrPoints) || 15));
  const maxAtrPts = Math.max(minAtrPts + 10, Math.round(Number(s.maxAtrPoints) || 300));
  const srLookback = Math.max(15, Math.round(Number(s.srLookbackBars) || 40));
  const srBufferPts = Math.max(0, Math.round(Number(s.srBufferPoints) || 20));
  const chopOn = s.chopFilterEnabled !== false;
  const candleOn = s.requireCandleConfirmation !== false;
  const minBodyPct = Math.min(85, Math.max(20, Number(s.minCandleBodyPercent) || 45));
  const startT = parseHhMm(c.startHour);
  const endT = parseHhMm(c.endHour);
  const useSession = startT.valid && endT.valid;
  const startDow = dayNameToDow(c.startDay);
  const endDow = dayNameToDow(c.endDay);
  const useDays = startDow >= 0 && endDow >= 0;

  return `//+------------------------------------------------------------------+
//| ${c.botName}.mq5 — CHINEXHUB Scalping (M1) Expert Advisor        |
//| Completed-candle confirmation, EMA 20/50 context, RSI 14,        |
//| ATR 14 volatility/SL, S/R guard, chop & spread filtering.        |
//+------------------------------------------------------------------+
#property copyright "CHINEXHUB"
#property version   "1.00"
#property description "Scalping (M1) - EMA 20/50, RSI 14, ATR 14, S/R, Candle & Chop Filters"
#include <Trade\\Trade.mqh>

CTrade trade;

input group "=== Execution & Risk ==="
input ENUM_TIMEFRAMES InpTimeframe       = ${tf};
input bool   InpAutoTrade                = ${c.tradingMode === "automatic" ? "true" : "false"}; // false = Signals Only
input int    InpTradeDirection           = ${mqlDirEnum(c.authorizedOrders)}; // 0=Both, 1=Buy, 2=Sell
input int    InpLotMode                  = ${mqlLotModeEnum(c.lotMode)}; // 0=Fixed, 1=Risk%, 2=Balance Ratio
input double InpLotValue                 = ${c.lotValue};
input int    InpMaxOpenOrders            = ${c.maxOrders};
input int    InpMaxSpreadPoints          = ${c.maxSpreadPoints};
input int    InpSlippagePoints           = ${c.slippagePoints};
input long   InpMagicNumber              = ${c.magicNumber};

input group "=== Stop Loss / Take Profit / Trailing ==="
input int    InpSLMode                   = ${mqlSlModeEnum(c.stopLossType)}; // 0=None,1=Pips,2=ATR,3=CandleHL,4=SwingHL
input double InpSLValue                  = ${c.stopLossValue};
input int    InpTPMode                   = ${mqlTpModeEnum(c.takeProfitType)}; // 0=None,1=Pips,2=RR,3=ATR,4=Opposite
input double InpTPValue                  = ${c.takeProfitValue};
input int    InpTrailMode                = ${mqlTrailModeEnum(c.trailingType)}; // 0=None,1=Pips,2=Step,3=ATR,4=BreakEven
input double InpTrailValue               = ${c.trailingValue};

${renderBasketInputsMql5(c)}

input group "=== Scalping Strategy Settings ==="
input int    InpEmaFastPeriod            = ${emaFast};
input int    InpEmaSlowPeriod            = ${emaSlow};
input int    InpRsiPeriod                = ${rsiPeriod};
input double InpRsiBuyMin                = ${rsiBuyMin};
input double InpRsiBuyMax                = ${rsiBuyMax};
input double InpRsiSellMin               = ${rsiSellMin};
input double InpRsiSellMax               = ${rsiSellMax};
input int    InpAtrPeriod                = ${atrPeriod};
input int    InpMinAtrPoints             = ${minAtrPts};
input int    InpMaxAtrPoints             = ${maxAtrPts};
input int    InpSRLookbackBars           = ${srLookback};
input int    InpSRBufferPoints           = ${srBufferPts};
input bool   InpEnableChopFilter         = ${chopOn ? "true" : "false"};
input bool   InpRequireCandleConfirm     = ${candleOn ? "true" : "false"};
input double InpMinCandleBodyPercent     = ${minBodyPct};

input group "=== Session & Alerts ==="
input bool   InpUseSessionFilter         = ${useSession ? "true" : "false"};
input int    InpStartHour                = ${startT.valid ? startT.h : 7};
input int    InpStartMinute              = ${startT.valid ? startT.m : 0};
input int    InpEndHour                  = ${endT.valid ? endT.h : 20};
input int    InpEndMinute                = ${endT.valid ? endT.m : 0};
input bool   InpUseDayFilter             = ${useDays ? "true" : "false"};
input int    InpStartDayOfWeek           = ${startDow >= 0 ? startDow : 1}; // 0=Sun..6=Sat
input int    InpEndDayOfWeek             = ${endDow >= 0 ? endDow : 5};
input bool   InpMobileAlert              = ${c.mobileAlert ? "true" : "false"};
input bool   InpEmailAlert               = ${c.emailAlert ? "true" : "false"};
input bool   InpSoundAlert               = ${c.soundAlert ? "true" : "false"};

int g_hEmaFast = INVALID_HANDLE;
int g_hEmaSlow = INVALID_HANDLE;
int g_hRsi     = INVALID_HANDLE;
int g_hAtr     = INVALID_HANDLE;
datetime g_lastBarTime = 0;
bool     g_basketClosing = false;
datetime g_basketCooldownUntil = 0;

double PipSize()
{
   return (_Digits == 3 || _Digits == 5) ? (_Point * 10.0) : _Point;
}

bool IsTradingSessionAllowed()
{
   MqlDateTime dt;
   TimeToStruct(TimeCurrent(), dt);

   if(InpUseDayFilter)
   {
      if(InpStartDayOfWeek <= InpEndDayOfWeek)
      {
         if(dt.day_of_week < InpStartDayOfWeek || dt.day_of_week > InpEndDayOfWeek)
            return false;
      }
      else
      {
         if(dt.day_of_week < InpStartDayOfWeek && dt.day_of_week > InpEndDayOfWeek)
            return false;
      }
   }

   if(InpUseSessionFilter)
   {
      int nowMins   = dt.hour * 60 + dt.min;
      int startMins = InpStartHour * 60 + InpStartMinute;
      int endMins   = InpEndHour * 60 + InpEndMinute;
      if(startMins <= endMins)
      {
         if(nowMins < startMins || nowMins > endMins)
            return false;
      }
      else
      {
         if(nowMins < startMins && nowMins > endMins)
            return false;
      }
   }
   return true;
}

void EmitAlert(string msg)
{
   Print(msg);
   Alert(msg);
   if(InpMobileAlert) SendNotification(msg);
   if(InpEmailAlert)  SendMail("CHINEXHUB Scalping Signal", msg);
   if(InpSoundAlert)  PlaySound("alert.wav");
}

int CountOpenPositions(int dirFilter)
{
   int count = 0;
   for(int i = PositionsTotal() - 1; i >= 0; i--)
   {
      ulong ticket = PositionGetTicket(i);
      if(ticket == 0 || !PositionSelectByTicket(ticket)) continue;
      if(PositionGetString(POSITION_SYMBOL) != _Symbol) continue;
      if(PositionGetInteger(POSITION_MAGIC) != InpMagicNumber) continue;
      long ptype = PositionGetInteger(POSITION_TYPE);
      if(dirFilter == 0 || (dirFilter == 1 && ptype == POSITION_TYPE_BUY) || (dirFilter == 2 && ptype == POSITION_TYPE_SELL))
         count++;
   }
   return count;
}

void ClosePositionsByType(ENUM_POSITION_TYPE targetType)
{
   for(int i = PositionsTotal() - 1; i >= 0; i--)
   {
      ulong ticket = PositionGetTicket(i);
      if(ticket == 0 || !PositionSelectByTicket(ticket)) continue;
      if(PositionGetString(POSITION_SYMBOL) != _Symbol) continue;
      if(PositionGetInteger(POSITION_MAGIC) != InpMagicNumber) continue;
      if((ENUM_POSITION_TYPE)PositionGetInteger(POSITION_TYPE) == targetType)
      {
         if(!trade.PositionClose(ticket))
            Print("Close failed ticket=", ticket, " err=", GetLastError());
      }
   }
}

double NormalizeLots(double rawLots)
{
   double minLot  = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MIN);
   double maxLot  = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MAX);
   double lotStep = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_STEP);
   if(lotStep <= 0.0) lotStep = 0.01;
   double lots = MathFloor(rawLots / lotStep) * lotStep;
   if(lots < minLot) lots = minLot;
   if(lots > maxLot) lots = maxLot;
   return NormalizeDouble(lots, 2);
}

double CalculateLots(double slDistancePrice)
{
   if(InpLotMode == 0)
      return NormalizeLots(InpLotValue);

   double balance = AccountInfoDouble(ACCOUNT_BALANCE);
   if(InpLotMode == 2)
      return NormalizeLots((balance / 1000.0) * 0.01);

   if(slDistancePrice <= 0.0)
      return NormalizeLots(SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MIN));

   double tickValue = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_VALUE);
   double tickSize  = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_SIZE);
   if(tickValue <= 0.0 || tickSize <= 0.0)
      return NormalizeLots(SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MIN));

   double riskMoney = balance * (InpLotValue / 100.0);
   double lossPerLot = (slDistancePrice / tickSize) * tickValue;
   if(lossPerLot <= 0.0)
      return NormalizeLots(SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MIN));

   return NormalizeLots(riskMoney / lossPerLot);
}

bool ComputeSupportResistance(int totalBars, double &supportOut, double &resistanceOut)
{
   int maxIdx = MathMin(InpSRLookbackBars + 1, totalBars - 2);
   if(maxIdx < 5) return false;

   resistanceOut = -1.0;
   supportOut    = 1e18;
   for(int i = 2; i <= maxIdx; i++)
   {
      double hi = iHigh(_Symbol, InpTimeframe, i);
      double lo = iLow(_Symbol, InpTimeframe, i);
      if(hi > resistanceOut) resistanceOut = hi;
      if(lo < supportOut)    supportOut = lo;
   }
   return (resistanceOut > supportOut && supportOut < 1e17);
}

bool IsChoppyMarket(double emaFast1, double emaSlow1, double atrVal, int totalBars)
{
   if(!InpEnableChopFilter) return false;
   if(atrVal <= 0.0 || totalBars < 10) return true;

   // 1) EMAs tangled tightly relative to current volatility
   if(MathAbs(emaFast1 - emaSlow1) < atrVal * 0.15)
      return true;

   // 2) Average body-to-range ratio over last 5 completed candles
   double sumRatio = 0.0;
   int validBars = 0;
   for(int i = 1; i <= 5; i++)
   {
      double hi = iHigh(_Symbol, InpTimeframe, i);
      double lo = iLow(_Symbol, InpTimeframe, i);
      double op = iOpen(_Symbol, InpTimeframe, i);
      double cl = iClose(_Symbol, InpTimeframe, i);
      double rng = hi - lo;
      if(rng > 0.0)
      {
         sumRatio += MathAbs(cl - op) / rng;
         validBars++;
      }
   }
   if(validBars == 0) return true;
   if((sumRatio / validBars) < 0.30)
      return true;

   return false;
}

bool HasBullishCandleConfirmation(int totalBars)
{
   if(!InpRequireCandleConfirm) return true;
   if(totalBars < 5) return false;

   double o1 = iOpen(_Symbol, InpTimeframe, 1);
   double c1 = iClose(_Symbol, InpTimeframe, 1);
   double h1 = iHigh(_Symbol, InpTimeframe, 1);
   double l1 = iLow(_Symbol, InpTimeframe, 1);
   double o2 = iOpen(_Symbol, InpTimeframe, 2);
   double c2 = iClose(_Symbol, InpTimeframe, 2);
   double rng = h1 - l1;
   if(rng <= 0.0) return false;

   double body = c1 - o1;
   double bodyPct = (MathAbs(c1 - o1) / rng) * 100.0;
   double lowerWick = MathMin(o1, c1) - l1;
   double upperWick = h1 - MathMax(o1, c1);

   bool strongBull   = (c1 > o1 && bodyPct >= InpMinCandleBodyPercent && (h1 - c1) <= rng * 0.30);
   bool bullEngulf   = (c1 > o1 && c2 < o2 && c1 >= o2 && o1 <= c2);
   bool bullPinBar   = (c1 >= o1 && lowerWick >= rng * 0.55 && upperWick <= rng * 0.20 && body >= -rng * 0.05);
   return (strongBull || bullEngulf || bullPinBar);
}

bool HasBearishCandleConfirmation(int totalBars)
{
   if(!InpRequireCandleConfirm) return true;
   if(totalBars < 5) return false;

   double o1 = iOpen(_Symbol, InpTimeframe, 1);
   double c1 = iClose(_Symbol, InpTimeframe, 1);
   double h1 = iHigh(_Symbol, InpTimeframe, 1);
   double l1 = iLow(_Symbol, InpTimeframe, 1);
   double o2 = iOpen(_Symbol, InpTimeframe, 2);
   double c2 = iClose(_Symbol, InpTimeframe, 2);
   double rng = h1 - l1;
   if(rng <= 0.0) return false;

   double body = o1 - c1;
   double bodyPct = (MathAbs(o1 - c1) / rng) * 100.0;
   double upperWick = h1 - MathMax(o1, c1);
   double lowerWick = MathMin(o1, c1) - l1;

   bool strongBear   = (c1 < o1 && bodyPct >= InpMinCandleBodyPercent && (c1 - l1) <= rng * 0.30);
   bool bearEngulf   = (c1 < o1 && c2 > o2 && c1 <= o2 && o1 >= c2);
   bool bearPinBar   = (c1 <= o1 && upperWick >= rng * 0.55 && lowerWick <= rng * 0.20 && body >= -rng * 0.05);
   return (strongBear || bearEngulf || bearPinBar);
}

void ComputeStopAndTarget(bool isBuy, double entryPrice, double atrVal, int totalBars, double &slOut, double &tpOut, double &slDistOut)
{
   double pip = PipSize();
   double minStopDist = (double)SymbolInfoInteger(_Symbol, SYMBOL_TRADE_STOPS_LEVEL) * _Point;
   slOut = 0.0;
   tpOut = 0.0;
   slDistOut = 0.0;

   if(InpSLMode == 1)
      slDistOut = InpSLValue * pip;
   else if(InpSLMode == 2)
      slDistOut = atrVal * InpSLValue;
   else if(InpSLMode == 3 && totalBars >= 3)
   {
      double refPrice = isBuy ? iLow(_Symbol, InpTimeframe, 1) : iHigh(_Symbol, InpTimeframe, 1);
      slDistOut = MathAbs(entryPrice - refPrice) + (2.0 * _Point);
   }
   else if(InpSLMode == 4 && totalBars >= 12)
   {
      int look = MathMin((int)MathMax(5, MathRound(InpSLValue)), totalBars - 2);
      double refPrice = isBuy ? iLow(_Symbol, InpTimeframe, 1) : iHigh(_Symbol, InpTimeframe, 1);
      for(int i = 2; i <= look; i++)
      {
         double v = isBuy ? iLow(_Symbol, InpTimeframe, i) : iHigh(_Symbol, InpTimeframe, i);
         if(isBuy && v < refPrice) refPrice = v;
         if(!isBuy && v > refPrice) refPrice = v;
      }
      slDistOut = MathAbs(entryPrice - refPrice) + (2.0 * _Point);
   }

   if(InpSLMode != 0)
   {
      if(slDistOut < minStopDist + _Point) slDistOut = minStopDist + (5.0 * _Point);
      slOut = isBuy ? (entryPrice - slDistOut) : (entryPrice + slDistOut);
      slOut = NormalizeDouble(slOut, _Digits);
   }

   double tpDist = 0.0;
   if(InpTPMode == 1)
      tpDist = InpTPValue * pip;
   else if(InpTPMode == 2 && slDistOut > 0.0)
      tpDist = slDistOut * InpTPValue;
   else if(InpTPMode == 3)
      tpDist = atrVal * InpTPValue;

   if(tpDist > 0.0)
   {
      if(tpDist < minStopDist + _Point) tpDist = minStopDist + (5.0 * _Point);
      tpOut = isBuy ? (entryPrice + tpDist) : (entryPrice - tpDist);
      tpOut = NormalizeDouble(tpOut, _Digits);
   }
}

void ManageTrailingStops(double atrVal)
{
   if(InpTrailMode == 0) return;
   double pip = PipSize();
   double minStopDist = (double)SymbolInfoInteger(_Symbol, SYMBOL_TRADE_STOPS_LEVEL) * _Point;
   double trailDist = (InpTrailMode == 3) ? (atrVal * InpTrailValue) : (InpTrailValue * pip);
   if(trailDist <= 0.0 || trailDist < minStopDist) return;

   double bid = SymbolInfoDouble(_Symbol, SYMBOL_BID);
   double ask = SymbolInfoDouble(_Symbol, SYMBOL_ASK);

   for(int i = PositionsTotal() - 1; i >= 0; i--)
   {
      ulong ticket = PositionGetTicket(i);
      if(ticket == 0 || !PositionSelectByTicket(ticket)) continue;
      if(PositionGetString(POSITION_SYMBOL) != _Symbol) continue;
      if(PositionGetInteger(POSITION_MAGIC) != InpMagicNumber) continue;

      long ptype = PositionGetInteger(POSITION_TYPE);
      double openPrice = PositionGetDouble(POSITION_PRICE_OPEN);
      double curSL     = PositionGetDouble(POSITION_SL);
      double curTP     = PositionGetDouble(POSITION_TP);

      if(ptype == POSITION_TYPE_BUY)
      {
         double newSL = curSL;
         if(InpTrailMode == 4)
         {
            if(bid - openPrice >= trailDist && (curSL < openPrice || curSL == 0.0))
               newSL = NormalizeDouble(openPrice + (2.0 * _Point), _Digits);
         }
         else if(bid - openPrice > trailDist)
         {
            double candidate = NormalizeDouble(bid - trailDist, _Digits);
            double stepBuf = (InpTrailMode == 2) ? (2.0 * pip) : _Point;
            if(candidate > curSL + stepBuf && (bid - candidate) >= minStopDist)
               newSL = candidate;
         }
         if(newSL != curSL && newSL > 0.0)
            trade.PositionModify(ticket, newSL, curTP);
      }
      else if(ptype == POSITION_TYPE_SELL)
      {
         double newSL = curSL;
         if(InpTrailMode == 4)
         {
            if(openPrice - ask >= trailDist && (curSL > openPrice || curSL == 0.0))
               newSL = NormalizeDouble(openPrice - (2.0 * _Point), _Digits);
         }
         else if(openPrice - ask > trailDist)
         {
            double candidate = NormalizeDouble(ask + trailDist, _Digits);
            double stepBuf = (InpTrailMode == 2) ? (2.0 * pip) : _Point;
            if((curSL == 0.0 || candidate < curSL - stepBuf) && (candidate - ask) >= minStopDist)
               newSL = candidate;
         }
         if(newSL != curSL && newSL > 0.0)
            trade.PositionModify(ticket, newSL, curTP);
      }
   }
}

${renderBasketHelpersMql5()}

int OnInit()
{
   trade.SetExpertMagicNumber(InpMagicNumber);
   trade.SetDeviationInPoints(InpSlippagePoints);
   trade.SetTypeFillingBySymbol(_Symbol);

   g_hEmaFast = iMA(_Symbol, InpTimeframe, InpEmaFastPeriod, 0, MODE_EMA, PRICE_CLOSE);
   g_hEmaSlow = iMA(_Symbol, InpTimeframe, InpEmaSlowPeriod, 0, MODE_EMA, PRICE_CLOSE);
   g_hRsi     = iRSI(_Symbol, InpTimeframe, InpRsiPeriod, PRICE_CLOSE);
   g_hAtr     = iATR(_Symbol, InpTimeframe, InpAtrPeriod);

   if(g_hEmaFast == INVALID_HANDLE || g_hEmaSlow == INVALID_HANDLE ||
      g_hRsi == INVALID_HANDLE || g_hAtr == INVALID_HANDLE)
   {
      Print("Failed to create indicator handles. Error=", GetLastError());
      return(INIT_FAILED);
   }
   g_lastBarTime = 0;
   g_basketClosing = false;
   g_basketCooldownUntil = 0;
   return(INIT_SUCCEEDED);
}

void OnDeinit(const int reason)
{
   if(g_hEmaFast != INVALID_HANDLE) IndicatorRelease(g_hEmaFast);
   if(g_hEmaSlow != INVALID_HANDLE) IndicatorRelease(g_hEmaSlow);
   if(g_hRsi     != INVALID_HANDLE) IndicatorRelease(g_hRsi);
   if(g_hAtr     != INVALID_HANDLE) IndicatorRelease(g_hAtr);
}

void OnTick()
{
   if(ManageBasketProfit()) return;

   int totalBars = iBars(_Symbol, InpTimeframe);
   int minRequired = MathMax(InpEmaSlowPeriod, InpSRLookbackBars) + 10;
   if(totalBars < minRequired) return;

   double atrBuf[];
   ArraySetAsSeries(atrBuf, true);
   if(CopyBuffer(g_hAtr, 0, 1, 2, atrBuf) < 2) return;
   double atrVal = atrBuf[0];
   if(atrVal <= 0.0) return;

   ManageTrailingStops(atrVal);

   // Evaluate entries strictly on completed candles (new bar)
   datetime curBarTime = iTime(_Symbol, InpTimeframe, 0);
   if(curBarTime == 0 || curBarTime == g_lastBarTime) return;
   g_lastBarTime = curBarTime;

   if(!IsTradingSessionAllowed()) return;

   long spreadPts = SymbolInfoInteger(_Symbol, SYMBOL_SPREAD);
   if(InpMaxSpreadPoints > 0 && spreadPts > InpMaxSpreadPoints) return;

   double atrPoints = atrVal / _Point;
   if(atrPoints < InpMinAtrPoints || atrPoints > InpMaxAtrPoints) return;

   double emaFast[], emaSlow[], rsi[];
   ArraySetAsSeries(emaFast, true);
   ArraySetAsSeries(emaSlow, true);
   ArraySetAsSeries(rsi, true);

   if(CopyBuffer(g_hEmaFast, 0, 1, 3, emaFast) < 3) return;
   if(CopyBuffer(g_hEmaSlow, 0, 1, 3, emaSlow) < 3) return;
   if(CopyBuffer(g_hRsi, 0, 1, 3, rsi) < 3) return;

   if(IsChoppyMarket(emaFast[0], emaSlow[0], atrVal, totalBars)) return;

   double support = 0.0, resistance = 0.0;
   if(!ComputeSupportResistance(totalBars, support, resistance)) return;

   double close1 = iClose(_Symbol, InpTimeframe, 1);
   double ask = SymbolInfoDouble(_Symbol, SYMBOL_ASK);
   double bid = SymbolInfoDouble(_Symbol, SYMBOL_BID);
   double srBuf = InpSRBufferPoints * _Point;

   // Directional context + slope (NOT a simple MA cross!)
   bool bullTrend = (emaFast[0] > emaSlow[0] && emaFast[0] > emaFast[1] && close1 > emaFast[0]);
   bool bearTrend = (emaFast[0] < emaSlow[0] && emaFast[0] < emaFast[1] && close1 < emaFast[0]);

   // Momentum confirmation via RSI 14
   bool bullMom = (rsi[0] >= InpRsiBuyMin && rsi[0] <= InpRsiBuyMax && rsi[0] >= rsi[1]);
   bool bearMom = (rsi[0] <= InpRsiSellMax && rsi[0] >= InpRsiSellMin && rsi[0] <= rsi[1]);

   // Avoid entering directly into opposing Support / Resistance
   bool buyRoom  = (resistance - ask) >= srBuf;
   bool sellRoom = (bid - support) >= srBuf;

   bool buySignal  = (bullTrend && bullMom && buyRoom && HasBullishCandleConfirmation(totalBars));
   bool sellSignal = (bearTrend && bearMom && sellRoom && HasBearishCandleConfirmation(totalBars));

   if(InpEnableBasketProfit && InpBasketCloseOpposite && InpAutoTrade)
   {
      int bOpen = 0, bBuy = 0, bSell = 0;
      double bNet = 0.0, bBestP = 0.0;
      ulong bBestTk = 0;
      GetBasketStats(bOpen, bBuy, bSell, bNet, bBestTk, bBestP);
      bool oppBear = (sellSignal || (bearTrend && bearMom && HasBearishCandleConfirmation(totalBars)));
      bool oppBull = (buySignal || (bullTrend && bullMom && HasBullishCandleConfirmation(totalBars)));
      if(bBuy > 0 && oppBear) { CloseBasketPositions("OppositeMomentum", bNet); return; }
      if(bSell > 0 && oppBull) { CloseBasketPositions("OppositeMomentum", bNet); return; }
   }

   if(buySignal && (InpTPMode == 4)) ClosePositionsByType(POSITION_TYPE_SELL);
   if(sellSignal && (InpTPMode == 4)) ClosePositionsByType(POSITION_TYPE_BUY);

   if(IsBasketCooldownActive()) return;
   if(CountOpenPositions(0) >= InpMaxOpenOrders) return;

   if(buySignal && (InpTradeDirection == 0 || InpTradeDirection == 1))
   {
      double sl = 0.0, tp = 0.0, slDist = 0.0;
      ComputeStopAndTarget(true, ask, atrVal, totalBars, sl, tp, slDist);
      double lots = CalculateLots(slDist);
      string msg = StringFormat("SCALPING BUY %s @ %.5f | SL=%.5f TP=%.5f RSI=%.1f ATR=%.1fpts", _Symbol, ask, sl, tp, rsi[0], atrPoints);
      if(!InpAutoTrade)
         EmitAlert("[SIGNALS ONLY] " + msg);
      else if(trade.Buy(lots, _Symbol, ask, sl, tp, "CHINEXHUB_Scalp_BUY"))
         EmitAlert("[EXECUTED] " + msg);
      else
         Print("BUY failed err=", GetLastError());
   }
   else if(sellSignal && (InpTradeDirection == 0 || InpTradeDirection == 2))
   {
      double sl = 0.0, tp = 0.0, slDist = 0.0;
      ComputeStopAndTarget(false, bid, atrVal, totalBars, sl, tp, slDist);
      double lots = CalculateLots(slDist);
      string msg = StringFormat("SCALPING SELL %s @ %.5f | SL=%.5f TP=%.5f RSI=%.1f ATR=%.1fpts", _Symbol, bid, sl, tp, rsi[0], atrPoints);
      if(!InpAutoTrade)
         EmitAlert("[SIGNALS ONLY] " + msg);
      else if(trade.Sell(lots, _Symbol, bid, sl, tp, "CHINEXHUB_Scalp_SELL"))
         EmitAlert("[EXECUTED] " + msg);
      else
         Print("SELL failed err=", GetLastError());
   }
}
`;
}

function buildScalpingMql4(c: NormalizedCommonCfg, s: Record<string, unknown>): string {
  const tf = s.timeframe === "M5" ? "PERIOD_M5" : "PERIOD_M1";
  const emaFast = Math.max(5, Math.round(Number(s.emaFastPeriod) || 20));
  const emaSlow = Math.max(emaFast + 1, Math.round(Number(s.emaSlowPeriod) || 50));
  const rsiPeriod = Math.max(5, Math.round(Number(s.rsiPeriod) || 14));
  const rsiBuyMin = Number(s.rsiBuyMin) || 52;
  const rsiBuyMax = Number(s.rsiBuyMax) || 72;
  const rsiSellMin = Number(s.rsiSellMin) || 28;
  const rsiSellMax = Number(s.rsiSellMax) || 48;
  const atrPeriod = Math.max(5, Math.round(Number(s.atrPeriod) || 14));
  const minAtrPts = Math.max(0, Math.round(Number(s.minAtrPoints) || 15));
  const maxAtrPts = Math.max(minAtrPts + 10, Math.round(Number(s.maxAtrPoints) || 300));
  const srLookback = Math.max(15, Math.round(Number(s.srLookbackBars) || 40));
  const srBufferPts = Math.max(0, Math.round(Number(s.srBufferPoints) || 20));
  const chopOn = s.chopFilterEnabled !== false;
  const candleOn = s.requireCandleConfirmation !== false;
  const minBodyPct = Math.min(85, Math.max(20, Number(s.minCandleBodyPercent) || 45));
  const startT = parseHhMm(c.startHour);
  const endT = parseHhMm(c.endHour);
  const useSession = startT.valid && endT.valid;
  const startDow = dayNameToDow(c.startDay);
  const endDow = dayNameToDow(c.endDay);
  const useDays = startDow >= 0 && endDow >= 0;

  return `#property strict
#property copyright "CHINEXHUB"
#property version   "1.00"
#property description "Scalping (M1) - EMA 20/50, RSI 14, ATR 14, S/R, Candle & Chop Filters"

input int    InpTimeframe            = ${tf};
input bool   InpAutoTrade            = ${c.tradingMode === "automatic" ? "true" : "false"}; // false = Signals Only
input int    InpTradeDirection       = ${mqlDirEnum(c.authorizedOrders)}; // 0=Both, 1=Buy, 2=Sell
input int    InpLotMode              = ${mqlLotModeEnum(c.lotMode)}; // 0=Fixed, 1=Risk%, 2=Balance Ratio
input double InpLotValue             = ${c.lotValue};
input int    InpMaxOpenOrders        = ${c.maxOrders};
input int    InpMaxSpreadPoints      = ${c.maxSpreadPoints};
input int    InpSlippagePoints       = ${c.slippagePoints};
input int    InpMagicNumber          = ${c.magicNumber};

input int    InpSLMode               = ${mqlSlModeEnum(c.stopLossType)}; // 0=None,1=Pips,2=ATR,3=CandleHL,4=SwingHL
input double InpSLValue              = ${c.stopLossValue};
input int    InpTPMode               = ${mqlTpModeEnum(c.takeProfitType)}; // 0=None,1=Pips,2=RR,3=ATR,4=Opposite
input double InpTPValue              = ${c.takeProfitValue};
input int    InpTrailMode            = ${mqlTrailModeEnum(c.trailingType)}; // 0=None,1=Pips,2=Step,3=ATR,4=BreakEven
input double InpTrailValue           = ${c.trailingValue};

${renderBasketInputsMql4(c)}

input int    InpEmaFastPeriod        = ${emaFast};
input int    InpEmaSlowPeriod        = ${emaSlow};
input int    InpRsiPeriod            = ${rsiPeriod};
input double InpRsiBuyMin            = ${rsiBuyMin};
input double InpRsiBuyMax            = ${rsiBuyMax};
input double InpRsiSellMin           = ${rsiSellMin};
input double InpRsiSellMax           = ${rsiSellMax};
input int    InpAtrPeriod            = ${atrPeriod};
input int    InpMinAtrPoints         = ${minAtrPts};
input int    InpMaxAtrPoints         = ${maxAtrPts};
input int    InpSRLookbackBars       = ${srLookback};
input int    InpSRBufferPoints       = ${srBufferPts};
input bool   InpEnableChopFilter     = ${chopOn ? "true" : "false"};
input bool   InpRequireCandleConfirm = ${candleOn ? "true" : "false"};
input double InpMinCandleBodyPercent = ${minBodyPct};

input bool   InpUseSessionFilter     = ${useSession ? "true" : "false"};
input int    InpStartHour            = ${startT.valid ? startT.h : 7};
input int    InpStartMinute          = ${startT.valid ? startT.m : 0};
input int    InpEndHour              = ${endT.valid ? endT.h : 20};
input int    InpEndMinute            = ${endT.valid ? endT.m : 0};
input bool   InpUseDayFilter         = ${useDays ? "true" : "false"};
input int    InpStartDayOfWeek       = ${startDow >= 0 ? startDow : 1};
input int    InpEndDayOfWeek         = ${endDow >= 0 ? endDow : 5};
input bool   InpMobileAlert          = ${c.mobileAlert ? "true" : "false"};
input bool   InpEmailAlert           = ${c.emailAlert ? "true" : "false"};
input bool   InpSoundAlert           = ${c.soundAlert ? "true" : "false"};

datetime g_lastBarTime = 0;
bool     g_basketClosing = false;
datetime g_basketCooldownUntil = 0;

double PipSize()
{
   return (Digits == 3 || Digits == 5) ? (Point * 10.0) : Point;
}

bool IsTradingSessionAllowed()
{
   int dow = TimeDayOfWeek(TimeCurrent());
   if(InpUseDayFilter)
   {
      if(InpStartDayOfWeek <= InpEndDayOfWeek)
      {
         if(dow < InpStartDayOfWeek || dow > InpEndDayOfWeek) return false;
      }
      else
      {
         if(dow < InpStartDayOfWeek && dow > InpEndDayOfWeek) return false;
      }
   }
   if(InpUseSessionFilter)
   {
      int nowMins   = TimeHour(TimeCurrent()) * 60 + TimeMinute(TimeCurrent());
      int startMins = InpStartHour * 60 + InpStartMinute;
      int endMins   = InpEndHour * 60 + InpEndMinute;
      if(startMins <= endMins)
      {
         if(nowMins < startMins || nowMins > endMins) return false;
      }
      else
      {
         if(nowMins < startMins && nowMins > endMins) return false;
      }
   }
   return true;
}

void EmitAlert(string msg)
{
   Print(msg);
   Alert(msg);
   if(InpMobileAlert) SendNotification(msg);
   if(InpEmailAlert)  SendMail("CHINEXHUB Scalping Signal", msg);
   if(InpSoundAlert)  PlaySound("alert.wav");
}

int CountOpenOrders(int dirFilter)
{
   int count = 0;
   for(int i = OrdersTotal() - 1; i >= 0; i--)
   {
      if(!OrderSelect(i, SELECT_BY_POS, MODE_TRADES)) continue;
      if(OrderSymbol() != Symbol() || OrderMagicNumber() != InpMagicNumber) continue;
      int t = OrderType();
      if(t != OP_BUY && t != OP_SELL) continue;
      if(dirFilter == 0 || (dirFilter == 1 && t == OP_BUY) || (dirFilter == 2 && t == OP_SELL))
         count++;
   }
   return count;
}

void CloseOrdersByType(int targetType)
{
   RefreshRates();
   for(int i = OrdersTotal() - 1; i >= 0; i--)
   {
      if(!OrderSelect(i, SELECT_BY_POS, MODE_TRADES)) continue;
      if(OrderSymbol() != Symbol() || OrderMagicNumber() != InpMagicNumber) continue;
      if(OrderType() != targetType) continue;
      double price = (targetType == OP_BUY) ? Bid : Ask;
      if(!OrderClose(OrderTicket(), OrderLots(), price, InpSlippagePoints, clrGray))
         Print("OrderClose failed ticket=", OrderTicket(), " err=", GetLastError());
   }
}

double NormalizeLots(double rawLots)
{
   double minLot  = MarketInfo(Symbol(), MODE_MINLOT);
   double maxLot  = MarketInfo(Symbol(), MODE_MAXLOT);
   double lotStep = MarketInfo(Symbol(), MODE_LOTSTEP);
   if(lotStep <= 0.0) lotStep = 0.01;
   double lots = MathFloor(rawLots / lotStep) * lotStep;
   if(lots < minLot) lots = minLot;
   if(lots > maxLot) lots = maxLot;
   return NormalizeDouble(lots, 2);
}

double CalculateLots(double slDistancePrice)
{
   if(InpLotMode == 0) return NormalizeLots(InpLotValue);
   if(InpLotMode == 2) return NormalizeLots((AccountBalance() / 1000.0) * 0.01);
   if(slDistancePrice <= 0.0) return NormalizeLots(MarketInfo(Symbol(), MODE_MINLOT));

   double tickValue = MarketInfo(Symbol(), MODE_TICKVALUE);
   double tickSize  = MarketInfo(Symbol(), MODE_TICKSIZE);
   if(tickValue <= 0.0 || tickSize <= 0.0) return NormalizeLots(MarketInfo(Symbol(), MODE_MINLOT));

   double riskMoney  = AccountBalance() * (InpLotValue / 100.0);
   double lossPerLot = (slDistancePrice / tickSize) * tickValue;
   if(lossPerLot <= 0.0) return NormalizeLots(MarketInfo(Symbol(), MODE_MINLOT));
   return NormalizeLots(riskMoney / lossPerLot);
}

bool ComputeSupportResistance(int totalBars, double &supportOut, double &resistanceOut)
{
   int maxIdx = MathMin(InpSRLookbackBars + 1, totalBars - 2);
   if(maxIdx < 5) return false;
   resistanceOut = -1.0;
   supportOut = 1e18;
   for(int i = 2; i <= maxIdx; i++)
   {
      double hi = iHigh(Symbol(), InpTimeframe, i);
      double lo = iLow(Symbol(), InpTimeframe, i);
      if(hi > resistanceOut) resistanceOut = hi;
      if(lo < supportOut)    supportOut = lo;
   }
   return (resistanceOut > supportOut && supportOut < 1e17);
}

bool IsChoppyMarket(double emaFast1, double emaSlow1, double atrVal, int totalBars)
{
   if(!InpEnableChopFilter) return false;
   if(atrVal <= 0.0 || totalBars < 10) return true;
   if(MathAbs(emaFast1 - emaSlow1) < atrVal * 0.15) return true;

   double sumRatio = 0.0;
   int validBars = 0;
   for(int i = 1; i <= 5; i++)
   {
      double rng = iHigh(Symbol(), InpTimeframe, i) - iLow(Symbol(), InpTimeframe, i);
      if(rng > 0.0)
      {
         sumRatio += MathAbs(iClose(Symbol(), InpTimeframe, i) - iOpen(Symbol(), InpTimeframe, i)) / rng;
         validBars++;
      }
   }
   if(validBars == 0 || (sumRatio / validBars) < 0.30) return true;
   return false;
}

bool HasCandleConfirm(bool isBuy, int totalBars)
{
   if(!InpRequireCandleConfirm) return true;
   if(totalBars < 5) return false;

   double o1 = iOpen(Symbol(), InpTimeframe, 1);
   double c1 = iClose(Symbol(), InpTimeframe, 1);
   double h1 = iHigh(Symbol(), InpTimeframe, 1);
   double l1 = iLow(Symbol(), InpTimeframe, 1);
   double o2 = iOpen(Symbol(), InpTimeframe, 2);
   double c2 = iClose(Symbol(), InpTimeframe, 2);
   double rng = h1 - l1;
   if(rng <= 0.0) return false;

   double bodyPct = (MathAbs(c1 - o1) / rng) * 100.0;
   double lowerWick = MathMin(o1, c1) - l1;
   double upperWick = h1 - MathMax(o1, c1);

   if(isBuy)
   {
      bool strongBull = (c1 > o1 && bodyPct >= InpMinCandleBodyPercent && (h1 - c1) <= rng * 0.30);
      bool bullEngulf = (c1 > o1 && c2 < o2 && c1 >= o2 && o1 <= c2);
      bool bullPin    = (c1 >= o1 && lowerWick >= rng * 0.55 && upperWick <= rng * 0.20);
      return (strongBull || bullEngulf || bullPin);
   }
   bool strongBear = (c1 < o1 && bodyPct >= InpMinCandleBodyPercent && (c1 - l1) <= rng * 0.30);
   bool bearEngulf = (c1 < o1 && c2 > o2 && c1 <= o2 && o1 >= c2);
   bool bearPin    = (c1 <= o1 && upperWick >= rng * 0.55 && lowerWick <= rng * 0.20);
   return (strongBear || bearEngulf || bearPin);
}

void ComputeStopAndTarget(bool isBuy, double entryPrice, double atrVal, int totalBars, double &slOut, double &tpOut, double &slDistOut)
{
   double pip = PipSize();
   double minStop = MarketInfo(Symbol(), MODE_STOPLEVEL) * Point;
   slOut = 0.0; tpOut = 0.0; slDistOut = 0.0;

   if(InpSLMode == 1) slDistOut = InpSLValue * pip;
   else if(InpSLMode == 2) slDistOut = atrVal * InpSLValue;
   else if(InpSLMode == 3 && totalBars >= 3)
   {
      double refP = isBuy ? iLow(Symbol(), InpTimeframe, 1) : iHigh(Symbol(), InpTimeframe, 1);
      slDistOut = MathAbs(entryPrice - refP) + (2.0 * Point);
   }
   else if(InpSLMode == 4 && totalBars >= 12)
   {
      int look = MathMin((int)MathMax(5, MathRound(InpSLValue)), totalBars - 2);
      double refP = isBuy ? iLow(Symbol(), InpTimeframe, 1) : iHigh(Symbol(), InpTimeframe, 1);
      for(int i = 2; i <= look; i++)
      {
         double v = isBuy ? iLow(Symbol(), InpTimeframe, i) : iHigh(Symbol(), InpTimeframe, i);
         if(isBuy && v < refP) refP = v;
         if(!isBuy && v > refP) refP = v;
      }
      slDistOut = MathAbs(entryPrice - refP) + (2.0 * Point);
   }

   if(InpSLMode != 0)
   {
      if(slDistOut < minStop + Point) slDistOut = minStop + (5.0 * Point);
      slOut = NormalizeDouble(isBuy ? entryPrice - slDistOut : entryPrice + slDistOut, Digits);
   }

   double tpDist = 0.0;
   if(InpTPMode == 1) tpDist = InpTPValue * pip;
   else if(InpTPMode == 2 && slDistOut > 0.0) tpDist = slDistOut * InpTPValue;
   else if(InpTPMode == 3) tpDist = atrVal * InpTPValue;

   if(tpDist > 0.0)
   {
      if(tpDist < minStop + Point) tpDist = minStop + (5.0 * Point);
      tpOut = NormalizeDouble(isBuy ? entryPrice + tpDist : entryPrice - tpDist, Digits);
   }
}

void ManageTrailingStops(double atrVal)
{
   if(InpTrailMode == 0) return;
   RefreshRates();
   double pip = PipSize();
   double minStop = MarketInfo(Symbol(), MODE_STOPLEVEL) * Point;
   double trailDist = (InpTrailMode == 3) ? (atrVal * InpTrailValue) : (InpTrailValue * pip);
   if(trailDist <= 0.0 || trailDist < minStop) return;

   for(int i = OrdersTotal() - 1; i >= 0; i--)
   {
      if(!OrderSelect(i, SELECT_BY_POS, MODE_TRADES)) continue;
      if(OrderSymbol() != Symbol() || OrderMagicNumber() != InpMagicNumber) continue;

      double curSL = OrderStopLoss();
      double newSL = curSL;
      if(OrderType() == OP_BUY)
      {
         if(InpTrailMode == 4)
         {
            if(Bid - OrderOpenPrice() >= trailDist && (curSL < OrderOpenPrice() || curSL == 0.0))
               newSL = NormalizeDouble(OrderOpenPrice() + (2.0 * Point), Digits);
         }
         else if(Bid - OrderOpenPrice() > trailDist)
         {
            double cand = NormalizeDouble(Bid - trailDist, Digits);
            double stepBuf = (InpTrailMode == 2) ? (2.0 * pip) : Point;
            if(cand > curSL + stepBuf && (Bid - cand) >= minStop) newSL = cand;
         }
      }
      else if(OrderType() == OP_SELL)
      {
         if(InpTrailMode == 4)
         {
            if(OrderOpenPrice() - Ask >= trailDist && (curSL > OrderOpenPrice() || curSL == 0.0))
               newSL = NormalizeDouble(OrderOpenPrice() - (2.0 * Point), Digits);
         }
         else if(OrderOpenPrice() - Ask > trailDist)
         {
            double cand = NormalizeDouble(Ask + trailDist, Digits);
            double stepBuf = (InpTrailMode == 2) ? (2.0 * pip) : Point;
            if((curSL == 0.0 || cand < curSL - stepBuf) && (cand - Ask) >= minStop) newSL = cand;
         }
      }
      if(newSL != curSL && newSL > 0.0)
      {
         if(!OrderModify(OrderTicket(), OrderOpenPrice(), newSL, OrderTakeProfit(), 0, clrDodgerBlue))
            Print("OrderModify failed err=", GetLastError());
      }
   }
}

${renderBasketHelpersMql4()}

int OnInit()
{
   g_lastBarTime = 0;
   g_basketClosing = false;
   g_basketCooldownUntil = 0;
   return(INIT_SUCCEEDED);
}

void OnTick()
{
   if(ManageBasketProfit()) return;

   int totalBars = iBars(Symbol(), InpTimeframe);
   if(totalBars < MathMax(InpEmaSlowPeriod, InpSRLookbackBars) + 10) return;

   double atrVal = iATR(Symbol(), InpTimeframe, InpAtrPeriod, 1);
   if(atrVal <= 0.0) return;

   ManageTrailingStops(atrVal);

   datetime curBarTime = iTime(Symbol(), InpTimeframe, 0);
   if(curBarTime == 0 || curBarTime == g_lastBarTime) return;
   g_lastBarTime = curBarTime;

   if(!IsTradingSessionAllowed()) return;
   double spreadPts = MarketInfo(Symbol(), MODE_SPREAD);
   if(InpMaxSpreadPoints > 0 && spreadPts > InpMaxSpreadPoints) return;

   double atrPts = atrVal / Point;
   if(atrPts < InpMinAtrPoints || atrPts > InpMaxAtrPoints) return;

   double emaFast1 = iMA(Symbol(), InpTimeframe, InpEmaFastPeriod, 0, MODE_EMA, PRICE_CLOSE, 1);
   double emaFast2 = iMA(Symbol(), InpTimeframe, InpEmaFastPeriod, 0, MODE_EMA, PRICE_CLOSE, 2);
   double emaSlow1 = iMA(Symbol(), InpTimeframe, InpEmaSlowPeriod, 0, MODE_EMA, PRICE_CLOSE, 1);
   double rsi1     = iRSI(Symbol(), InpTimeframe, InpRsiPeriod, PRICE_CLOSE, 1);
   double rsi2     = iRSI(Symbol(), InpTimeframe, InpRsiPeriod, PRICE_CLOSE, 2);

   if(IsChoppyMarket(emaFast1, emaSlow1, atrVal, totalBars)) return;

   double support = 0.0, resistance = 0.0;
   if(!ComputeSupportResistance(totalBars, support, resistance)) return;

   RefreshRates();
   double close1 = iClose(Symbol(), InpTimeframe, 1);
   double srBuf  = InpSRBufferPoints * Point;

   bool bullTrend = (emaFast1 > emaSlow1 && emaFast1 > emaFast2 && close1 > emaFast1);
   bool bearTrend = (emaFast1 < emaSlow1 && emaFast1 < emaFast2 && close1 < emaFast1);
   bool bullMom   = (rsi1 >= InpRsiBuyMin && rsi1 <= InpRsiBuyMax && rsi1 >= rsi2);
   bool bearMom   = (rsi1 <= InpRsiSellMax && rsi1 >= InpRsiSellMin && rsi1 <= rsi2);
   bool buyRoom   = (resistance - Ask) >= srBuf;
   bool sellRoom  = (Bid - support) >= srBuf;

   bool buySignal  = (bullTrend && bullMom && buyRoom && HasCandleConfirm(true, totalBars));
   bool sellSignal = (bearTrend && bearMom && sellRoom && HasCandleConfirm(false, totalBars));

   if(InpEnableBasketProfit && InpBasketCloseOpposite && InpAutoTrade)
   {
      int bOpen = 0, bBuy = 0, bSell = 0, bBestTk = -1;
      double bNet = 0.0, bBestP = 0.0;
      GetBasketStats(bOpen, bBuy, bSell, bNet, bBestTk, bBestP);
      bool oppBear = (sellSignal || (bearTrend && bearMom && HasCandleConfirm(false, totalBars)));
      bool oppBull = (buySignal || (bullTrend && bullMom && HasCandleConfirm(true, totalBars)));
      if(bBuy > 0 && oppBear) { CloseBasketPositions("OppositeMomentum", bNet); return; }
      if(bSell > 0 && oppBull) { CloseBasketPositions("OppositeMomentum", bNet); return; }
   }

   if(buySignal && InpTPMode == 4) CloseOrdersByType(OP_SELL);
   if(sellSignal && InpTPMode == 4) CloseOrdersByType(OP_BUY);

   if(IsBasketCooldownActive()) return;
   if(CountOpenOrders(0) >= InpMaxOpenOrders) return;

   if(buySignal && (InpTradeDirection == 0 || InpTradeDirection == 1))
   {
      double sl = 0.0, tp = 0.0, slDist = 0.0;
      ComputeStopAndTarget(true, Ask, atrVal, totalBars, sl, tp, slDist);
      double lots = CalculateLots(slDist);
      string msg = StringFormat("SCALPING BUY %s @ %.5f | SL=%.5f TP=%.5f RSI=%.1f", Symbol(), Ask, sl, tp, rsi1);
      if(!InpAutoTrade) EmitAlert("[SIGNALS ONLY] " + msg);
      else
      {
         int tk = OrderSend(Symbol(), OP_BUY, lots, Ask, InpSlippagePoints, sl, tp, "CHINEXHUB_Scalp_BUY", InpMagicNumber, 0, clrGreen);
         if(tk > 0) EmitAlert("[EXECUTED] " + msg);
         else Print("BUY OrderSend failed err=", GetLastError());
      }
   }
   else if(sellSignal && (InpTradeDirection == 0 || InpTradeDirection == 2))
   {
      double sl = 0.0, tp = 0.0, slDist = 0.0;
      ComputeStopAndTarget(false, Bid, atrVal, totalBars, sl, tp, slDist);
      double lots = CalculateLots(slDist);
      string msg = StringFormat("SCALPING SELL %s @ %.5f | SL=%.5f TP=%.5f RSI=%.1f", Symbol(), Bid, sl, tp, rsi1);
      if(!InpAutoTrade) EmitAlert("[SIGNALS ONLY] " + msg);
      else
      {
         int tk = OrderSend(Symbol(), OP_SELL, lots, Bid, InpSlippagePoints, sl, tp, "CHINEXHUB_Scalp_SELL", InpMagicNumber, 0, clrRed);
         if(tk > 0) EmitAlert("[EXECUTED] " + msg);
         else Print("SELL OrderSend failed err=", GetLastError());
      }
   }
}
`;
}

function buildTrendlineMql5(c: NormalizedCommonCfg, t: Record<string, unknown>): string {
  const tf = t.timeframe === "M5" ? "PERIOD_M5" : "PERIOD_M1";
  const useHtf = t.htfConfirmation === "M5";
  const lookback = Math.max(30, Math.round(Number(t.swingLookbackBars) || 80));
  const pivot = Math.min(8, Math.max(2, Math.round(Number(t.swingPivotStrength) || 3)));
  const minTouches = Math.min(5, Math.max(2, Math.round(Number(t.minTrendlineTouches) || 2)));
  const maxRetest = Math.min(50, Math.max(3, Math.round(Number(t.maxRetestBars) || 15)));
  const retestTol = Math.min(1.5, Math.max(0.1, Number(t.retestToleranceAtr) || 0.35));
  const reqFvgDs = t.requireFvgOrDemandSupply !== false;
  const fvgMinGap = Math.max(1, Math.round(Number(t.fvgMinGapPoints) || 10));
  const reqConfirm = t.requireConfirmationCandle !== false;
  const revOn = t.enableReversalDetection !== false;
  const revSweep = t.reversalLiquiditySweep !== false;
  const revFalse = t.reversalFalseBreakout !== false;
  const revCandle = t.reversalEngulfingPinBar !== false;
  const revBos = t.reversalBosChoch !== false;
  const revFvg = t.reversalFvgConfirm !== false;
  const revMinConf = Math.min(5, Math.max(2, Math.round(Number(t.reversalMinConfluence) || 2)));
  const startT = parseHhMm(c.startHour);
  const endT = parseHhMm(c.endHour);
  const useSession = startT.valid && endT.valid;
  const startDow = dayNameToDow(c.startDay);
  const endDow = dayNameToDow(c.endDay);
  const useDays = startDow >= 0 && endDow >= 0;

  return `//+------------------------------------------------------------------+
//| ${c.botName}.mq5 — CHINEXHUB Trendline Breakout & Retest (M1)    |
//| Swing-high/low trendlines, completed breakout close, retest      |
//| state machine, FVG / Demand-Supply / Rejection confirmation,     |
//| and multi-factor reversal detection (Sweep, False BO, Engulfing, |
//| Pin Bar, BOS/CHOCH, FVG confluence).                             |
//+------------------------------------------------------------------+
#property copyright "CHINEXHUB"
#property version   "1.00"
#property description "Trendline Breakout & Retest (M1) with FVG & Multi-Factor Reversal Detection"
#include <Trade\\Trade.mqh>

CTrade trade;

input group "=== Execution & Risk ==="
input ENUM_TIMEFRAMES InpTimeframe         = ${tf};
input bool   InpUseHtfConfirmation         = ${useHtf ? "true" : "false"}; // M5 direction confirmation
input bool   InpAutoTrade                  = ${c.tradingMode === "automatic" ? "true" : "false"}; // false = Signals Only
input int    InpTradeDirection             = ${mqlDirEnum(c.authorizedOrders)}; // 0=Both, 1=Buy, 2=Sell
input int    InpLotMode                    = ${mqlLotModeEnum(c.lotMode)}; // 0=Fixed, 1=Risk%, 2=Balance Ratio
input double InpLotValue                   = ${c.lotValue};
input int    InpMaxOpenOrders              = ${c.maxOrders};
input int    InpMaxSpreadPoints            = ${c.maxSpreadPoints};
input int    InpSlippagePoints             = ${c.slippagePoints};
input long   InpMagicNumber                = ${c.magicNumber};

input group "=== Stop Loss / Take Profit / Trailing ==="
input int    InpSLMode                     = ${mqlSlModeEnum(c.stopLossType)}; // 0=None,1=Pips,2=ATR,3=CandleHL,4=SwingHL
input double InpSLValue                    = ${c.stopLossValue};
input int    InpTPMode                     = ${mqlTpModeEnum(c.takeProfitType)}; // 0=None,1=Pips,2=RR,3=ATR,4=Opposite
input double InpTPValue                    = ${c.takeProfitValue};
input int    InpTrailMode                  = ${mqlTrailModeEnum(c.trailingType)}; // 0=None,1=Pips,2=Step,3=ATR,4=BreakEven
input double InpTrailValue                 = ${c.trailingValue};

${renderBasketInputsMql5(c)}

input group "=== Trendline Breakout & Retest ==="
input int    InpSwingLookbackBars          = ${lookback};
input int    InpSwingPivotStrength         = ${pivot};
input int    InpMinTrendlineTouches        = ${minTouches};
input int    InpMaxRetestBars              = ${maxRetest};
input double InpRetestToleranceAtr         = ${retestTol};
input bool   InpRequireFvgOrDemandSupply   = ${reqFvgDs ? "true" : "false"};
input int    InpFvgMinGapPoints            = ${fvgMinGap};
input bool   InpRequireConfirmCandle       = ${reqConfirm ? "true" : "false"};

input group "=== Multi-Factor Reversal Detection ==="
input bool   InpEnableReversalDetection    = ${revOn ? "true" : "false"};
input bool   InpRevLiquiditySweep          = ${revSweep ? "true" : "false"};
input bool   InpRevFalseBreakout           = ${revFalse ? "true" : "false"};
input bool   InpRevEngulfingPinBar         = ${revCandle ? "true" : "false"};
input bool   InpRevBosChoch                = ${revBos ? "true" : "false"};
input bool   InpRevFvgConfirm              = ${revFvg ? "true" : "false"};
input int    InpRevMinConfluence           = ${revMinConf}; // Minimum >= 2 confirmations

input group "=== Session & Alerts ==="
input bool   InpUseSessionFilter           = ${useSession ? "true" : "false"};
input int    InpStartHour                  = ${startT.valid ? startT.h : 7};
input int    InpStartMinute                = ${startT.valid ? startT.m : 0};
input int    InpEndHour                    = ${endT.valid ? endT.h : 20};
input int    InpEndMinute                  = ${endT.valid ? endT.m : 0};
input bool   InpUseDayFilter               = ${useDays ? "true" : "false"};
input int    InpStartDayOfWeek             = ${startDow >= 0 ? startDow : 1};
input int    InpEndDayOfWeek               = ${endDow >= 0 ? endDow : 5};
input bool   InpMobileAlert                = ${c.mobileAlert ? "true" : "false"};
input bool   InpEmailAlert                 = ${c.emailAlert ? "true" : "false"};
input bool   InpSoundAlert                 = ${c.soundAlert ? "true" : "false"};

struct SwingPoint { int shift; double price; };

int g_hAtr = INVALID_HANDLE;
int g_hHtfEmaFast = INVALID_HANDLE;
int g_hHtfEmaSlow = INVALID_HANDLE;
datetime g_lastBarTime = 0;
bool     g_basketClosing = false;
datetime g_basketCooldownUntil = 0;

// Retest state machine (persists across closed bars)
bool     g_buyWaitRetest  = false;
datetime g_buyBreakTime   = 0;
double   g_buyAnchorPrice = 0.0;
double   g_buySlopePerBar = 0.0;
int      g_buyWaitBars    = 0;

bool     g_sellWaitRetest  = false;
datetime g_sellBreakTime   = 0;
double   g_sellAnchorPrice = 0.0;
double   g_sellSlopePerBar = 0.0;
int      g_sellWaitBars    = 0;

double PipSize()
{
   return (_Digits == 3 || _Digits == 5) ? (_Point * 10.0) : _Point;
}

void EmitAlert(string msg)
{
   Print(msg);
   Alert(msg);
   if(InpMobileAlert) SendNotification(msg);
   if(InpEmailAlert)  SendMail("CHINEXHUB Trendline Signal", msg);
   if(InpSoundAlert)  PlaySound("alert.wav");
}

bool IsSessionAllowed()
{
   MqlDateTime dt;
   TimeToStruct(TimeCurrent(), dt);
   if(InpUseDayFilter)
   {
      if(InpStartDayOfWeek <= InpEndDayOfWeek)
      {
         if(dt.day_of_week < InpStartDayOfWeek || dt.day_of_week > InpEndDayOfWeek) return false;
      }
      else
      {
         if(dt.day_of_week < InpStartDayOfWeek && dt.day_of_week > InpEndDayOfWeek) return false;
      }
   }
   if(InpUseSessionFilter)
   {
      int nowM = dt.hour * 60 + dt.min;
      int sM   = InpStartHour * 60 + InpStartMinute;
      int eM   = InpEndHour * 60 + InpEndMinute;
      if(sM <= eM) { if(nowM < sM || nowM > eM) return false; }
      else { if(nowM < sM && nowM > eM) return false; }
   }
   return true;
}

int CountOpenPositions()
{
   int count = 0;
   for(int i = PositionsTotal() - 1; i >= 0; i--)
   {
      ulong tk = PositionGetTicket(i);
      if(tk == 0 || !PositionSelectByTicket(tk)) continue;
      if(PositionGetString(POSITION_SYMBOL) == _Symbol && PositionGetInteger(POSITION_MAGIC) == InpMagicNumber)
         count++;
   }
   return count;
}

void ClosePositionsByType(ENUM_POSITION_TYPE targetType)
{
   for(int i = PositionsTotal() - 1; i >= 0; i--)
   {
      ulong tk = PositionGetTicket(i);
      if(tk == 0 || !PositionSelectByTicket(tk)) continue;
      if(PositionGetString(POSITION_SYMBOL) != _Symbol || PositionGetInteger(POSITION_MAGIC) != InpMagicNumber) continue;
      if((ENUM_POSITION_TYPE)PositionGetInteger(POSITION_TYPE) == targetType)
         trade.PositionClose(tk);
   }
}

double NormalizeLots(double rawLots)
{
   double minLot = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MIN);
   double maxLot = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MAX);
   double step   = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_STEP);
   if(step <= 0.0) step = 0.01;
   double lots = MathFloor(rawLots / step) * step;
   if(lots < minLot) lots = minLot;
   if(lots > maxLot) lots = maxLot;
   return NormalizeDouble(lots, 2);
}

double CalculateLots(double slDist)
{
   if(InpLotMode == 0) return NormalizeLots(InpLotValue);
   double balance = AccountInfoDouble(ACCOUNT_BALANCE);
   if(InpLotMode == 2) return NormalizeLots((balance / 1000.0) * 0.01);
   if(slDist <= 0.0) return NormalizeLots(SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MIN));
   double tickVal  = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_VALUE);
   double tickSize = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_SIZE);
   if(tickVal <= 0.0 || tickSize <= 0.0) return NormalizeLots(SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MIN));
   double riskMoney  = balance * (InpLotValue / 100.0);
   double lossPerLot = (slDist / tickSize) * tickVal;
   if(lossPerLot <= 0.0) return NormalizeLots(SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MIN));
   return NormalizeLots(riskMoney / lossPerLot);
}

bool CheckHtfBias(bool wantBull)
{
   if(!InpUseHtfConfirmation) return true;
   if(iBars(_Symbol, PERIOD_M5) < 60) return false;
   double fast[], slow[];
   ArraySetAsSeries(fast, true);
   ArraySetAsSeries(slow, true);
   if(CopyBuffer(g_hHtfEmaFast, 0, 1, 2, fast) < 2) return false;
   if(CopyBuffer(g_hHtfEmaSlow, 0, 1, 2, slow) < 2) return false;
   double c5 = iClose(_Symbol, PERIOD_M5, 1);
   return wantBull ? (fast[0] >= slow[0] || c5 > fast[0]) : (fast[0] <= slow[0] || c5 < fast[0]);
}

bool FindSwingHighs(int totalBars, SwingPoint &outArr[])
{
   ArrayResize(outArr, 0);
   int maxShift = MathMin(InpSwingLookbackBars, totalBars - InpSwingPivotStrength - 2);
   for(int i = InpSwingPivotStrength + 1; i <= maxShift; i++)
   {
      double hi = iHigh(_Symbol, InpTimeframe, i);
      bool isPivot = true;
      for(int k = 1; k <= InpSwingPivotStrength; k++)
      {
         if(iHigh(_Symbol, InpTimeframe, i - k) >= hi || iHigh(_Symbol, InpTimeframe, i + k) > hi)
         { isPivot = false; break; }
      }
      if(isPivot)
      {
         int sz = ArraySize(outArr);
         ArrayResize(outArr, sz + 1);
         outArr[sz].shift = i;
         outArr[sz].price = hi;
         if(sz + 1 >= 6) break;
      }
   }
   return (ArraySize(outArr) >= 2);
}

bool FindSwingLows(int totalBars, SwingPoint &outArr[])
{
   ArrayResize(outArr, 0);
   int maxShift = MathMin(InpSwingLookbackBars, totalBars - InpSwingPivotStrength - 2);
   for(int i = InpSwingPivotStrength + 1; i <= maxShift; i++)
   {
      double lo = iLow(_Symbol, InpTimeframe, i);
      bool isPivot = true;
      for(int k = 1; k <= InpSwingPivotStrength; k++)
      {
         if(iLow(_Symbol, InpTimeframe, i - k) <= lo || iLow(_Symbol, InpTimeframe, i + k) < lo)
         { isPivot = false; break; }
      }
      if(isPivot)
      {
         int sz = ArraySize(outArr);
         ArrayResize(outArr, sz + 1);
         outArr[sz].shift = i;
         outArr[sz].price = lo;
         if(sz + 1 >= 6) break;
      }
   }
   return (ArraySize(outArr) >= 2);
}

// Build valid descending trendline from swing highs (for BUY breakout)
bool GetValidDescendingTrendline(SwingPoint &highs[], double atrVal, double &lineAt1, double &lineAt2, double &slopePerBar)
{
   int n = ArraySize(highs);
   if(n < 2) return false;
   double tol = atrVal * InpRetestToleranceAtr;

   for(int newerIdx = 0; newerIdx < n - 1; newerIdx++)
   {
      for(int olderIdx = newerIdx + 1; olderIdx < n; olderIdx++)
      {
         SwingPoint pNew = highs[newerIdx];
         SwingPoint pOld = highs[olderIdx];
         if(pOld.shift <= pNew.shift || pOld.price <= pNew.price) continue;

         double slope = (pNew.price - pOld.price) / (double)(pOld.shift - pNew.shift); // positive shift delta, negative slope
         int touches = 0;
         for(int t = 0; t < n; t++)
         {
            double expected = pOld.price + slope * (double)(pOld.shift - highs[t].shift);
            if(MathAbs(highs[t].price - expected) <= tol) touches++;
         }
         if(touches < InpMinTrendlineTouches) continue;

         lineAt1 = pOld.price + slope * (double)(pOld.shift - 1);
         lineAt2 = pOld.price + slope * (double)(pOld.shift - 2);
         slopePerBar = slope;
         return true;
      }
   }
   return false;
}

// Build valid ascending trendline from swing lows (for SELL breakout)
bool GetValidAscendingTrendline(SwingPoint &lows[], double atrVal, double &lineAt1, double &lineAt2, double &slopePerBar)
{
   int n = ArraySize(lows);
   if(n < 2) return false;
   double tol = atrVal * InpRetestToleranceAtr;

   for(int newerIdx = 0; newerIdx < n - 1; newerIdx++)
   {
      for(int olderIdx = newerIdx + 1; olderIdx < n; olderIdx++)
      {
         SwingPoint pNew = lows[newerIdx];
         SwingPoint pOld = lows[olderIdx];
         if(pOld.shift <= pNew.shift || pOld.price >= pNew.price) continue;

         double slope = (pNew.price - pOld.price) / (double)(pOld.shift - pNew.shift); // positive slope
         int touches = 0;
         for(int t = 0; t < n; t++)
         {
            double expected = pOld.price + slope * (double)(pOld.shift - lows[t].shift);
            if(MathAbs(lows[t].price - expected) <= tol) touches++;
         }
         if(touches < InpMinTrendlineTouches) continue;

         lineAt1 = pOld.price + slope * (double)(pOld.shift - 1);
         lineAt2 = pOld.price + slope * (double)(pOld.shift - 2);
         slopePerBar = slope;
         return true;
      }
   }
   return false;
}

bool HasBullishFVG(int totalBars)
{
   double minGap = InpFvgMinGapPoints * _Point;
   for(int i = 1; i <= 5 && (i + 2) < totalBars; i++)
   {
      double gap = iLow(_Symbol, InpTimeframe, i) - iHigh(_Symbol, InpTimeframe, i + 2);
      if(gap >= minGap) return true;
   }
   return false;
}

bool HasBearishFVG(int totalBars)
{
   double minGap = InpFvgMinGapPoints * _Point;
   for(int i = 1; i <= 5 && (i + 2) < totalBars; i++)
   {
      double gap = iLow(_Symbol, InpTimeframe, i + 2) - iHigh(_Symbol, InpTimeframe, i);
      if(gap >= minGap) return true;
   }
   return false;
}

bool HasBullishRejectionOrDemand(int totalBars, double retestLevel, double tol)
{
   if(totalBars < 8) return false;
   double o1 = iOpen(_Symbol, InpTimeframe, 1);
   double c1 = iClose(_Symbol, InpTimeframe, 1);
   double h1 = iHigh(_Symbol, InpTimeframe, 1);
   double l1 = iLow(_Symbol, InpTimeframe, 1);
   double rng = h1 - l1;
   if(rng > 0.0)
   {
      double lowerWick = MathMin(o1, c1) - l1;
      double body = MathAbs(c1 - o1);
      if(lowerWick >= rng * 0.45 && lowerWick >= body * 1.2) return true;
   }
   // Demand base check: prior bullish displacement bar starting near retest level
   for(int i = 2; i <= 6; i++)
   {
      if(iClose(_Symbol, InpTimeframe, i) > iOpen(_Symbol, InpTimeframe, i))
      {
         double baseLow = iLow(_Symbol, InpTimeframe, i);
         if(l1 >= baseLow - tol && l1 <= retestLevel + tol) return true;
      }
   }
   return false;
}

bool HasBearishRejectionOrSupply(int totalBars, double retestLevel, double tol)
{
   if(totalBars < 8) return false;
   double o1 = iOpen(_Symbol, InpTimeframe, 1);
   double c1 = iClose(_Symbol, InpTimeframe, 1);
   double h1 = iHigh(_Symbol, InpTimeframe, 1);
   double l1 = iLow(_Symbol, InpTimeframe, 1);
   double rng = h1 - l1;
   if(rng > 0.0)
   {
      double upperWick = h1 - MathMax(o1, c1);
      double body = MathAbs(c1 - o1);
      if(upperWick >= rng * 0.45 && upperWick >= body * 1.2) return true;
   }
   // Supply base check: prior bearish displacement bar starting near retest level
   for(int i = 2; i <= 6; i++)
   {
      if(iClose(_Symbol, InpTimeframe, i) < iOpen(_Symbol, InpTimeframe, i))
      {
         double baseHigh = iHigh(_Symbol, InpTimeframe, i);
         if(h1 <= baseHigh + tol && h1 >= retestLevel - tol) return true;
      }
   }
   return false;
}

bool HasConfirmCandle(bool isBuy)
{
   if(!InpRequireConfirmCandle) return true;
   double o1 = iOpen(_Symbol, InpTimeframe, 1);
   double c1 = iClose(_Symbol, InpTimeframe, 1);
   double h1 = iHigh(_Symbol, InpTimeframe, 1);
   double l1 = iLow(_Symbol, InpTimeframe, 1);
   double rng = h1 - l1;
   if(rng <= 0.0) return false;
   return isBuy ? (c1 > o1 && (c1 - l1) >= rng * 0.55) : (c1 < o1 && (h1 - c1) >= rng * 0.55);
}

int EvaluateReversalConfluence(bool wantBull, SwingPoint &highs[], SwingPoint &lows[], int totalBars)
{
   if(!InpEnableReversalDetection || totalBars < 15) return 0;
   int score = 0;

   double o1 = iOpen(_Symbol, InpTimeframe, 1);
   double c1 = iClose(_Symbol, InpTimeframe, 1);
   double h1 = iHigh(_Symbol, InpTimeframe, 1);
   double l1 = iLow(_Symbol, InpTimeframe, 1);
   double o2 = iOpen(_Symbol, InpTimeframe, 2);
   double c2 = iClose(_Symbol, InpTimeframe, 2);
   double h2 = iHigh(_Symbol, InpTimeframe, 2);
   double l2 = iLow(_Symbol, InpTimeframe, 2);
   double rng1 = h1 - l1;

   // 1) Liquidity sweep
   if(InpRevLiquiditySweep)
   {
      if(wantBull && ArraySize(lows) > 0 && l1 < lows[0].price && c1 > lows[0].price) score++;
      if(!wantBull && ArraySize(highs) > 0 && h1 > highs[0].price && c1 < highs[0].price) score++;
   }

   // 2) False breakout reclaim
   if(InpRevFalseBreakout)
   {
      if(wantBull && ArraySize(lows) > 0 && c2 < lows[0].price && c1 > lows[0].price && c1 > o1) score++;
      if(!wantBull && ArraySize(highs) > 0 && c2 > highs[0].price && c1 < highs[0].price && c1 < o1) score++;
   }

   // 3) Engulfing or Pin bar rejection
   if(InpRevEngulfingPinBar && rng1 > 0.0)
   {
      if(wantBull)
      {
         bool engulf = (c1 > o1 && c2 < o2 && c1 >= o2 && o1 <= c2);
         bool pin    = ((MathMin(o1, c1) - l1) >= rng1 * 0.55 && (h1 - MathMax(o1, c1)) <= rng1 * 0.25);
         if(engulf || pin) score++;
      }
      else
      {
         bool engulf = (c1 < o1 && c2 > o2 && c1 <= o2 && o1 >= c2);
         bool pin    = ((h1 - MathMax(o1, c1)) >= rng1 * 0.55 && (MathMin(o1, c1) - l1) <= rng1 * 0.25);
         if(engulf || pin) score++;
      }
   }

   // 4) Break of Structure (BOS) / Change of Character (CHOCH)
   if(InpRevBosChoch)
   {
      if(wantBull && ArraySize(highs) > 0 && c1 > highs[0].price && c2 <= highs[0].price) score++;
      if(!wantBull && ArraySize(lows) > 0 && c1 < lows[0].price && c2 >= lows[0].price) score++;
   }

   // 5) FVG reversal confirmation
   if(InpRevFvgConfirm)
   {
      if(wantBull && HasBullishFVG(totalBars)) score++;
      if(!wantBull && HasBearishFVG(totalBars)) score++;
   }

   // Avoid triggering false positives purely from a quiet inside bar
   if(wantBull && h1 <= h2 && l1 >= l2) return 0;
   if(!wantBull && h1 <= h2 && l1 >= l2) return 0;

   return score;
}

void ComputeStopAndTarget(bool isBuy, double entryPrice, double atrVal, int totalBars, double &slOut, double &tpOut, double &slDistOut)
{
   double pip = PipSize();
   double minStop = (double)SymbolInfoInteger(_Symbol, SYMBOL_TRADE_STOPS_LEVEL) * _Point;
   slOut = 0.0; tpOut = 0.0; slDistOut = 0.0;

   if(InpSLMode == 1) slDistOut = InpSLValue * pip;
   else if(InpSLMode == 2) slDistOut = atrVal * InpSLValue;
   else if(InpSLMode == 3 && totalBars >= 3)
   {
      double refP = isBuy ? iLow(_Symbol, InpTimeframe, 1) : iHigh(_Symbol, InpTimeframe, 1);
      slDistOut = MathAbs(entryPrice - refP) + (2.0 * _Point);
   }
   else if(InpSLMode == 4 && totalBars >= 12)
   {
      int look = MathMin((int)MathMax(5, MathRound(InpSLValue)), totalBars - 2);
      double refP = isBuy ? iLow(_Symbol, InpTimeframe, 1) : iHigh(_Symbol, InpTimeframe, 1);
      for(int i = 2; i <= look; i++)
      {
         double v = isBuy ? iLow(_Symbol, InpTimeframe, i) : iHigh(_Symbol, InpTimeframe, i);
         if(isBuy && v < refP) refP = v;
         if(!isBuy && v > refP) refP = v;
      }
      slDistOut = MathAbs(entryPrice - refP) + (2.0 * _Point);
   }

   if(InpSLMode != 0)
   {
      if(slDistOut < minStop + _Point) slDistOut = minStop + (5.0 * _Point);
      slOut = NormalizeDouble(isBuy ? entryPrice - slDistOut : entryPrice + slDistOut, _Digits);
   }

   double tpDist = 0.0;
   if(InpTPMode == 1) tpDist = InpTPValue * pip;
   else if(InpTPMode == 2 && slDistOut > 0.0) tpDist = slDistOut * InpTPValue;
   else if(InpTPMode == 3) tpDist = atrVal * InpTPValue;
   if(tpDist > 0.0)
   {
      if(tpDist < minStop + _Point) tpDist = minStop + (5.0 * _Point);
      tpOut = NormalizeDouble(isBuy ? entryPrice + tpDist : entryPrice - tpDist, _Digits);
   }
}

void ManageTrailingStops(double atrVal)
{
   if(InpTrailMode == 0) return;
   double pip = PipSize();
   double minStop = (double)SymbolInfoInteger(_Symbol, SYMBOL_TRADE_STOPS_LEVEL) * _Point;
   double trailDist = (InpTrailMode == 3) ? (atrVal * InpTrailValue) : (InpTrailValue * pip);
   if(trailDist <= 0.0 || trailDist < minStop) return;

   double bid = SymbolInfoDouble(_Symbol, SYMBOL_BID);
   double ask = SymbolInfoDouble(_Symbol, SYMBOL_ASK);

   for(int i = PositionsTotal() - 1; i >= 0; i--)
   {
      ulong tk = PositionGetTicket(i);
      if(tk == 0 || !PositionSelectByTicket(tk)) continue;
      if(PositionGetString(POSITION_SYMBOL) != _Symbol || PositionGetInteger(POSITION_MAGIC) != InpMagicNumber) continue;
      long ptype = PositionGetInteger(POSITION_TYPE);
      double op = PositionGetDouble(POSITION_PRICE_OPEN);
      double curSL = PositionGetDouble(POSITION_SL);
      double curTP = PositionGetDouble(POSITION_TP);
      double newSL = curSL;

      if(ptype == POSITION_TYPE_BUY)
      {
         if(InpTrailMode == 4)
         {
            if(bid - op >= trailDist && (curSL < op || curSL == 0.0))
               newSL = NormalizeDouble(op + (2.0 * _Point), _Digits);
         }
         else if(bid - op > trailDist)
         {
            double cand = NormalizeDouble(bid - trailDist, _Digits);
            double stepBuf = (InpTrailMode == 2) ? (2.0 * pip) : _Point;
            if(cand > curSL + stepBuf && (bid - cand) >= minStop) newSL = cand;
         }
      }
      else if(ptype == POSITION_TYPE_SELL)
      {
         if(InpTrailMode == 4)
         {
            if(op - ask >= trailDist && (curSL > op || curSL == 0.0))
               newSL = NormalizeDouble(op - (2.0 * _Point), _Digits);
         }
         else if(op - ask > trailDist)
         {
            double cand = NormalizeDouble(ask + trailDist, _Digits);
            double stepBuf = (InpTrailMode == 2) ? (2.0 * pip) : _Point;
            if((curSL == 0.0 || cand < curSL - stepBuf) && (cand - ask) >= minStop) newSL = cand;
         }
      }
      if(newSL != curSL && newSL > 0.0) trade.PositionModify(tk, newSL, curTP);
   }
}

void ExecuteSignal(bool isBuy, string reason, double atrVal, int totalBars)
{
   if(g_basketClosing || (InpBasketCooldownSeconds > 0 && g_basketCooldownUntil > 0 && TimeCurrent() < g_basketCooldownUntil))
      return;

   if(InpTPMode == 4)
      ClosePositionsByType(isBuy ? POSITION_TYPE_SELL : POSITION_TYPE_BUY);

   if(CountOpenPositions() >= InpMaxOpenOrders) return;
   if(isBuy && InpTradeDirection == 2) return;
   if(!isBuy && InpTradeDirection == 1) return;

   double entry = isBuy ? SymbolInfoDouble(_Symbol, SYMBOL_ASK) : SymbolInfoDouble(_Symbol, SYMBOL_BID);
   double sl = 0.0, tp = 0.0, slDist = 0.0;
   ComputeStopAndTarget(isBuy, entry, atrVal, totalBars, sl, tp, slDist);
   double lots = CalculateLots(slDist);
   string dir = isBuy ? "BUY" : "SELL";
   string msg = StringFormat("TRENDLINE %s (%s) %s @ %.5f | SL=%.5f TP=%.5f", dir, reason, _Symbol, entry, sl, tp);

   if(!InpAutoTrade)
      EmitAlert("[SIGNALS ONLY] " + msg);
   else if(isBuy ? trade.Buy(lots, _Symbol, entry, sl, tp, "CHX_TL_" + reason) : trade.Sell(lots, _Symbol, entry, sl, tp, "CHX_TL_" + reason))
      EmitAlert("[EXECUTED] " + msg);
   else
      Print("Order failed err=", GetLastError());
}

${renderBasketHelpersMql5()}

int OnInit()
{
   trade.SetExpertMagicNumber(InpMagicNumber);
   trade.SetDeviationInPoints(InpSlippagePoints);
   trade.SetTypeFillingBySymbol(_Symbol);

   g_hAtr = iATR(_Symbol, InpTimeframe, 14);
   if(g_hAtr == INVALID_HANDLE) return(INIT_FAILED);

   if(InpUseHtfConfirmation)
   {
      g_hHtfEmaFast = iMA(_Symbol, PERIOD_M5, 20, 0, MODE_EMA, PRICE_CLOSE);
      g_hHtfEmaSlow = iMA(_Symbol, PERIOD_M5, 50, 0, MODE_EMA, PRICE_CLOSE);
      if(g_hHtfEmaFast == INVALID_HANDLE || g_hHtfEmaSlow == INVALID_HANDLE) return(INIT_FAILED);
   }
   g_lastBarTime = 0;
   g_basketClosing = false;
   g_basketCooldownUntil = 0;
   return(INIT_SUCCEEDED);
}

void OnDeinit(const int reason)
{
   if(g_hAtr != INVALID_HANDLE)        IndicatorRelease(g_hAtr);
   if(g_hHtfEmaFast != INVALID_HANDLE) IndicatorRelease(g_hHtfEmaFast);
   if(g_hHtfEmaSlow != INVALID_HANDLE) IndicatorRelease(g_hHtfEmaSlow);
}

void OnTick()
{
   if(ManageBasketProfit()) return;

   int totalBars = iBars(_Symbol, InpTimeframe);
   if(totalBars < InpSwingLookbackBars + InpSwingPivotStrength + 10) return;

   double atrBuf[];
   ArraySetAsSeries(atrBuf, true);
   if(CopyBuffer(g_hAtr, 0, 1, 2, atrBuf) < 2) return;
   double atrVal = atrBuf[0];
   if(atrVal <= 0.0) return;

   ManageTrailingStops(atrVal);

   // Completed-candle evaluation only
   datetime curBarTime = iTime(_Symbol, InpTimeframe, 0);
   if(curBarTime == 0 || curBarTime == g_lastBarTime) return;
   g_lastBarTime = curBarTime;

   if(!IsSessionAllowed()) return;
   if(InpMaxSpreadPoints > 0 && SymbolInfoInteger(_Symbol, SYMBOL_SPREAD) > InpMaxSpreadPoints) return;

   SwingPoint highs[], lows[];
   bool hasHighs = FindSwingHighs(totalBars, highs);
   bool hasLows  = FindSwingLows(totalBars, lows);

   double close1 = iClose(_Symbol, InpTimeframe, 1);
   double close2 = iClose(_Symbol, InpTimeframe, 2);
   double high1  = iHigh(_Symbol, InpTimeframe, 1);
   double low1   = iLow(_Symbol, InpTimeframe, 1);
   double tol    = atrVal * InpRetestToleranceAtr;

   // --- STEP 1–3: Detect new descending trendline breakout (BUY setup) ---
   if(hasHighs && !g_buyWaitRetest)
   {
      double tl1 = 0.0, tl2 = 0.0, slope = 0.0;
      if(GetValidDescendingTrendline(highs, atrVal, tl1, tl2, slope))
      {
         if(close1 > tl1 && close2 <= tl2)
         {
            g_buyWaitRetest  = true;
            g_buyBreakTime   = curBarTime;
            g_buyAnchorPrice = tl1;
            g_buySlopePerBar = slope;
            g_buyWaitBars    = 0;
         }
      }
   }

   // --- STEP 4–7: Manage BUY retest & confirmation ---
   if(g_buyWaitRetest)
   {
      g_buyWaitBars++;
      double projectedLine = g_buyAnchorPrice + g_buySlopePerBar * (double)g_buyWaitBars;
      bool touchedRetest = (low1 <= projectedLine + tol && close1 >= projectedLine - tol);
      bool fvgOrDemand   = !InpRequireFvgOrDemandSupply || HasBullishFVG(totalBars) || HasBullishRejectionOrDemand(totalBars, projectedLine, tol);
      if(touchedRetest && fvgOrDemand && HasConfirmCandle(true) && CheckHtfBias(true))
      {
         g_buyWaitRetest = false;
         ExecuteSignal(true, "BO_Retest", atrVal, totalBars);
         return;
      }
      if(g_buyWaitBars > InpMaxRetestBars || close1 < projectedLine - (1.5 * atrVal))
         g_buyWaitRetest = false;
   }

   // --- STEP 1–3: Detect new ascending trendline breakout (SELL setup) ---
   if(hasLows && !g_sellWaitRetest)
   {
      double tl1 = 0.0, tl2 = 0.0, slope = 0.0;
      if(GetValidAscendingTrendline(lows, atrVal, tl1, tl2, slope))
      {
         if(close1 < tl1 && close2 >= tl2)
         {
            g_sellWaitRetest  = true;
            g_sellBreakTime   = curBarTime;
            g_sellAnchorPrice = tl1;
            g_sellSlopePerBar = slope;
            g_sellWaitBars    = 0;
         }
      }
   }

   // --- STEP 4–7: Manage SELL retest & confirmation ---
   if(g_sellWaitRetest)
   {
      g_sellWaitBars++;
      double projectedLine = g_sellAnchorPrice + g_sellSlopePerBar * (double)g_sellWaitBars;
      bool touchedRetest = (high1 >= projectedLine - tol && close1 <= projectedLine + tol);
      bool fvgOrSupply   = !InpRequireFvgOrDemandSupply || HasBearishFVG(totalBars) || HasBearishRejectionOrSupply(totalBars, projectedLine, tol);
      if(touchedRetest && fvgOrSupply && HasConfirmCandle(false) && CheckHtfBias(false))
      {
         g_sellWaitRetest = false;
         ExecuteSignal(false, "BO_Retest", atrVal, totalBars);
         return;
      }
      if(g_sellWaitBars > InpMaxRetestBars || close1 > projectedLine + (1.5 * atrVal))
         g_sellWaitRetest = false;
   }

   // --- Multi-factor Reversal Detection (requires >= InpRevMinConfluence, min 2) ---
   int requiredConf = (int)MathMax(2, InpRevMinConfluence);
   int bullRevScore = EvaluateReversalConfluence(true, highs, lows, totalBars);
   int bearRevScore = EvaluateReversalConfluence(false, highs, lows, totalBars);

   if(InpEnableBasketProfit && InpBasketCloseOpposite && InpAutoTrade)
   {
      int bOpen = 0, bBuy = 0, bSell = 0;
      double bNet = 0.0, bBestP = 0.0;
      ulong bBestTk = 0;
      GetBasketStats(bOpen, bBuy, bSell, bNet, bBestTk, bBestP);
      if(bBuy > 0 && bearRevScore >= requiredConf && bearRevScore > bullRevScore) { CloseBasketPositions("OppositeMomentum", bNet); return; }
      if(bSell > 0 && bullRevScore >= requiredConf && bullRevScore > bearRevScore) { CloseBasketPositions("OppositeMomentum", bNet); return; }
   }

   if(IsBasketCooldownActive()) return;

   if(bullRevScore >= requiredConf && bullRevScore > bearRevScore && CheckHtfBias(true))
      ExecuteSignal(true, "Reversal_" + IntegerToString(bullRevScore) + "c", atrVal, totalBars);
   else if(bearRevScore >= requiredConf && bearRevScore > bullRevScore && CheckHtfBias(false))
      ExecuteSignal(false, "Reversal_" + IntegerToString(bearRevScore) + "c", atrVal, totalBars);
}
`;
}

function buildTrendlineMql4(c: NormalizedCommonCfg, t: Record<string, unknown>): string {
  const tf = t.timeframe === "M5" ? "PERIOD_M5" : "PERIOD_M1";
  const useHtf = t.htfConfirmation === "M5";
  const lookback = Math.max(30, Math.round(Number(t.swingLookbackBars) || 80));
  const pivot = Math.min(8, Math.max(2, Math.round(Number(t.swingPivotStrength) || 3)));
  const minTouches = Math.min(5, Math.max(2, Math.round(Number(t.minTrendlineTouches) || 2)));
  const maxRetest = Math.min(50, Math.max(3, Math.round(Number(t.maxRetestBars) || 15)));
  const retestTol = Math.min(1.5, Math.max(0.1, Number(t.retestToleranceAtr) || 0.35));
  const reqFvgDs = t.requireFvgOrDemandSupply !== false;
  const fvgMinGap = Math.max(1, Math.round(Number(t.fvgMinGapPoints) || 10));
  const reqConfirm = t.requireConfirmationCandle !== false;
  const revOn = t.enableReversalDetection !== false;
  const revSweep = t.reversalLiquiditySweep !== false;
  const revFalse = t.reversalFalseBreakout !== false;
  const revCandle = t.reversalEngulfingPinBar !== false;
  const revBos = t.reversalBosChoch !== false;
  const revFvg = t.reversalFvgConfirm !== false;
  const revMinConf = Math.min(5, Math.max(2, Math.round(Number(t.reversalMinConfluence) || 2)));
  const startT = parseHhMm(c.startHour);
  const endT = parseHhMm(c.endHour);
  const useSession = startT.valid && endT.valid;
  const startDow = dayNameToDow(c.startDay);
  const endDow = dayNameToDow(c.endDay);
  const useDays = startDow >= 0 && endDow >= 0;

  return `#property strict
#property copyright "CHINEXHUB"
#property version   "1.00"
#property description "Trendline Breakout & Retest (M1) with FVG & Multi-Factor Reversal Detection"

input int    InpTimeframe                = ${tf};
input bool   InpUseHtfConfirmation       = ${useHtf ? "true" : "false"};
input bool   InpAutoTrade                = ${c.tradingMode === "automatic" ? "true" : "false"};
input int    InpTradeDirection           = ${mqlDirEnum(c.authorizedOrders)}; // 0=Both,1=Buy,2=Sell
input int    InpLotMode                  = ${mqlLotModeEnum(c.lotMode)}; // 0=Fixed,1=Risk%,2=Balance Ratio
input double InpLotValue                 = ${c.lotValue};
input int    InpMaxOpenOrders            = ${c.maxOrders};
input int    InpMaxSpreadPoints          = ${c.maxSpreadPoints};
input int    InpSlippagePoints           = ${c.slippagePoints};
input int    InpMagicNumber              = ${c.magicNumber};

input int    InpSLMode                   = ${mqlSlModeEnum(c.stopLossType)}; // 0=None,1=Pips,2=ATR,3=CandleHL,4=SwingHL
input double InpSLValue                  = ${c.stopLossValue};
input int    InpTPMode                   = ${mqlTpModeEnum(c.takeProfitType)}; // 0=None,1=Pips,2=RR,3=ATR,4=Opposite
input double InpTPValue                  = ${c.takeProfitValue};
input int    InpTrailMode                = ${mqlTrailModeEnum(c.trailingType)}; // 0=None,1=Pips,2=Step,3=ATR,4=BreakEven
input double InpTrailValue               = ${c.trailingValue};

${renderBasketInputsMql4(c)}

input int    InpSwingLookbackBars        = ${lookback};
input int    InpSwingPivotStrength       = ${pivot};
input int    InpMinTrendlineTouches      = ${minTouches};
input int    InpMaxRetestBars            = ${maxRetest};
input double InpRetestToleranceAtr       = ${retestTol};
input bool   InpRequireFvgOrDemandSupply = ${reqFvgDs ? "true" : "false"};
input int    InpFvgMinGapPoints          = ${fvgMinGap};
input bool   InpRequireConfirmCandle     = ${reqConfirm ? "true" : "false"};

input bool   InpEnableReversalDetection  = ${revOn ? "true" : "false"};
input bool   InpRevLiquiditySweep        = ${revSweep ? "true" : "false"};
input bool   InpRevFalseBreakout         = ${revFalse ? "true" : "false"};
input bool   InpRevEngulfingPinBar       = ${revCandle ? "true" : "false"};
input bool   InpRevBosChoch              = ${revBos ? "true" : "false"};
input bool   InpRevFvgConfirm            = ${revFvg ? "true" : "false"};
input int    InpRevMinConfluence         = ${revMinConf};

input bool   InpUseSessionFilter         = ${useSession ? "true" : "false"};
input int    InpStartHour                = ${startT.valid ? startT.h : 7};
input int    InpStartMinute              = ${startT.valid ? startT.m : 0};
input int    InpEndHour                  = ${endT.valid ? endT.h : 20};
input int    InpEndMinute                = ${endT.valid ? endT.m : 0};
input bool   InpUseDayFilter             = ${useDays ? "true" : "false"};
input int    InpStartDayOfWeek           = ${startDow >= 0 ? startDow : 1};
input int    InpEndDayOfWeek             = ${endDow >= 0 ? endDow : 5};
input bool   InpMobileAlert              = ${c.mobileAlert ? "true" : "false"};
input bool   InpEmailAlert               = ${c.emailAlert ? "true" : "false"};
input bool   InpSoundAlert               = ${c.soundAlert ? "true" : "false"};

datetime g_lastBarTime = 0;
bool     g_basketClosing = false;
datetime g_basketCooldownUntil = 0;

bool   g_buyWaitRetest = false;
double g_buyAnchorPrice = 0.0, g_buySlope = 0.0;
int    g_buyWaitBars = 0;

bool   g_sellWaitRetest = false;
double g_sellAnchorPrice = 0.0, g_sellSlope = 0.0;
int    g_sellWaitBars = 0;

double PipSize() { return (Digits == 3 || Digits == 5) ? (Point * 10.0) : Point; }

void EmitAlert(string msg)
{
   Print(msg);
   Alert(msg);
   if(InpMobileAlert) SendNotification(msg);
   if(InpEmailAlert)  SendMail("CHINEXHUB Trendline Signal", msg);
   if(InpSoundAlert)  PlaySound("alert.wav");
}

bool IsSessionAllowed()
{
   int dow = TimeDayOfWeek(TimeCurrent());
   if(InpUseDayFilter)
   {
      if(InpStartDayOfWeek <= InpEndDayOfWeek)
      { if(dow < InpStartDayOfWeek || dow > InpEndDayOfWeek) return false; }
      else
      { if(dow < InpStartDayOfWeek && dow > InpEndDayOfWeek) return false; }
   }
   if(InpUseSessionFilter)
   {
      int nowM = TimeHour(TimeCurrent()) * 60 + TimeMinute(TimeCurrent());
      int sM   = InpStartHour * 60 + InpStartMinute;
      int eM   = InpEndHour * 60 + InpEndMinute;
      if(sM <= eM) { if(nowM < sM || nowM > eM) return false; }
      else { if(nowM < sM && nowM > eM) return false; }
   }
   return true;
}

int CountOpenOrders()
{
   int count = 0;
   for(int i = OrdersTotal() - 1; i >= 0; i--)
   {
      if(!OrderSelect(i, SELECT_BY_POS, MODE_TRADES)) continue;
      if(OrderSymbol() == Symbol() && OrderMagicNumber() == InpMagicNumber && (OrderType() == OP_BUY || OrderType() == OP_SELL))
         count++;
   }
   return count;
}

void CloseOrdersByType(int t)
{
   RefreshRates();
   for(int i = OrdersTotal() - 1; i >= 0; i--)
   {
      if(!OrderSelect(i, SELECT_BY_POS, MODE_TRADES)) continue;
      if(OrderSymbol() != Symbol() || OrderMagicNumber() != InpMagicNumber || OrderType() != t) continue;
      if(!OrderClose(OrderTicket(), OrderLots(), (t == OP_BUY ? Bid : Ask), InpSlippagePoints, clrGray))
         Print("OrderClose err=", GetLastError());
   }
}

double NormalizeLots(double rawLots)
{
   double minLot = MarketInfo(Symbol(), MODE_MINLOT);
   double maxLot = MarketInfo(Symbol(), MODE_MAXLOT);
   double step   = MarketInfo(Symbol(), MODE_LOTSTEP);
   if(step <= 0.0) step = 0.01;
   double lots = MathFloor(rawLots / step) * step;
   if(lots < minLot) lots = minLot;
   if(lots > maxLot) lots = maxLot;
   return NormalizeDouble(lots, 2);
}

double CalculateLots(double slDist)
{
   if(InpLotMode == 0) return NormalizeLots(InpLotValue);
   if(InpLotMode == 2) return NormalizeLots((AccountBalance() / 1000.0) * 0.01);
   if(slDist <= 0.0) return NormalizeLots(MarketInfo(Symbol(), MODE_MINLOT));
   double tv = MarketInfo(Symbol(), MODE_TICKVALUE);
   double ts = MarketInfo(Symbol(), MODE_TICKSIZE);
   if(tv <= 0.0 || ts <= 0.0) return NormalizeLots(MarketInfo(Symbol(), MODE_MINLOT));
   double riskMoney = AccountBalance() * (InpLotValue / 100.0);
   double lossPerLot = (slDist / ts) * tv;
   if(lossPerLot <= 0.0) return NormalizeLots(MarketInfo(Symbol(), MODE_MINLOT));
   return NormalizeLots(riskMoney / lossPerLot);
}

bool CheckHtfBias(bool wantBull)
{
   if(!InpUseHtfConfirmation) return true;
   if(iBars(Symbol(), PERIOD_M5) < 60) return false;
   double f = iMA(Symbol(), PERIOD_M5, 20, 0, MODE_EMA, PRICE_CLOSE, 1);
   double s = iMA(Symbol(), PERIOD_M5, 50, 0, MODE_EMA, PRICE_CLOSE, 1);
   double c5 = iClose(Symbol(), PERIOD_M5, 1);
   return wantBull ? (f >= s || c5 > f) : (f <= s || c5 < f);
}

int FindSwings(bool highs, int totalBars, int &shifts[], double &prices[])
{
   ArrayResize(shifts, 0); ArrayResize(prices, 0);
   int maxS = MathMin(InpSwingLookbackBars, totalBars - InpSwingPivotStrength - 2);
   for(int i = InpSwingPivotStrength + 1; i <= maxS; i++)
   {
      double v = highs ? iHigh(Symbol(), InpTimeframe, i) : iLow(Symbol(), InpTimeframe, i);
      bool ok = true;
      for(int k = 1; k <= InpSwingPivotStrength; k++)
      {
         double a = highs ? iHigh(Symbol(), InpTimeframe, i - k) : iLow(Symbol(), InpTimeframe, i - k);
         double b = highs ? iHigh(Symbol(), InpTimeframe, i + k) : iLow(Symbol(), InpTimeframe, i + k);
         if(highs ? (a >= v || b > v) : (a <= v || b < v)) { ok = false; break; }
      }
      if(ok)
      {
         int sz = ArraySize(shifts);
         ArrayResize(shifts, sz + 1); ArrayResize(prices, sz + 1);
         shifts[sz] = i; prices[sz] = v;
         if(sz + 1 >= 6) break;
      }
   }
   return ArraySize(shifts);
}

bool GetTrendline(bool desc, int &shifts[], double &prices[], double atrVal, double &tl1, double &tl2, double &slopeOut)
{
   int n = ArraySize(shifts);
   if(n < 2) return false;
   double tol = atrVal * InpRetestToleranceAtr;
   for(int nw = 0; nw < n - 1; nw++)
   {
      for(int ol = nw + 1; ol < n; ol++)
      {
         if(shifts[ol] <= shifts[nw]) continue;
         if(desc && prices[ol] <= prices[nw]) continue;
         if(!desc && prices[ol] >= prices[nw]) continue;
         double slope = (prices[nw] - prices[ol]) / (double)(shifts[ol] - shifts[nw]);
         int touches = 0;
         for(int k = 0; k < n; k++)
         {
            double expP = prices[ol] + slope * (double)(shifts[ol] - shifts[k]);
            if(MathAbs(prices[k] - expP) <= tol) touches++;
         }
         if(touches < InpMinTrendlineTouches) continue;
         tl1 = prices[ol] + slope * (double)(shifts[ol] - 1);
         tl2 = prices[ol] + slope * (double)(shifts[ol] - 2);
         slopeOut = slope;
         return true;
      }
   }
   return false;
}

bool HasFVG(bool bull, int totalBars)
{
   double minGap = InpFvgMinGapPoints * Point;
   for(int i = 1; i <= 5 && (i + 2) < totalBars; i++)
   {
      double gap = bull
         ? (iLow(Symbol(), InpTimeframe, i) - iHigh(Symbol(), InpTimeframe, i + 2))
         : (iLow(Symbol(), InpTimeframe, i + 2) - iHigh(Symbol(), InpTimeframe, i));
      if(gap >= minGap) return true;
   }
   return false;
}

bool HasRejectionOrZone(bool bull, int totalBars, double lvl, double tol)
{
   if(totalBars < 8) return false;
   double o1 = iOpen(Symbol(), InpTimeframe, 1);
   double c1 = iClose(Symbol(), InpTimeframe, 1);
   double h1 = iHigh(Symbol(), InpTimeframe, 1);
   double l1 = iLow(Symbol(), InpTimeframe, 1);
   double rng = h1 - l1;
   if(rng > 0.0)
   {
      double wick = bull ? (MathMin(o1, c1) - l1) : (h1 - MathMax(o1, c1));
      if(wick >= rng * 0.45 && wick >= MathAbs(c1 - o1) * 1.2) return true;
   }
   for(int i = 2; i <= 6; i++)
   {
      if(bull && iClose(Symbol(), InpTimeframe, i) > iOpen(Symbol(), InpTimeframe, i))
      {
         double bLo = iLow(Symbol(), InpTimeframe, i);
         if(l1 >= bLo - tol && l1 <= lvl + tol) return true;
      }
      if(!bull && iClose(Symbol(), InpTimeframe, i) < iOpen(Symbol(), InpTimeframe, i))
      {
         double bHi = iHigh(Symbol(), InpTimeframe, i);
         if(h1 <= bHi + tol && h1 >= lvl - tol) return true;
      }
   }
   return false;
}

bool HasConfirmCandle(bool bull)
{
   if(!InpRequireConfirmCandle) return true;
   double o1 = iOpen(Symbol(), InpTimeframe, 1);
   double c1 = iClose(Symbol(), InpTimeframe, 1);
   double h1 = iHigh(Symbol(), InpTimeframe, 1);
   double l1 = iLow(Symbol(), InpTimeframe, 1);
   double rng = h1 - l1;
   if(rng <= 0.0) return false;
   return bull ? (c1 > o1 && (c1 - l1) >= rng * 0.55) : (c1 < o1 && (h1 - c1) >= rng * 0.55);
}

int ReversalScore(bool bull, double &hiP[], double &loP[], int totalBars)
{
   if(!InpEnableReversalDetection || totalBars < 15) return 0;
   int score = 0;
   double o1 = iOpen(Symbol(), InpTimeframe, 1), c1 = iClose(Symbol(), InpTimeframe, 1);
   double h1 = iHigh(Symbol(), InpTimeframe, 1), l1 = iLow(Symbol(), InpTimeframe, 1);
   double o2 = iOpen(Symbol(), InpTimeframe, 2), c2 = iClose(Symbol(), InpTimeframe, 2);
   double h2 = iHigh(Symbol(), InpTimeframe, 2), l2 = iLow(Symbol(), InpTimeframe, 2);
   double rng1 = h1 - l1;
   if(h1 <= h2 && l1 >= l2) return 0;

   if(InpRevLiquiditySweep)
   {
      if(bull && ArraySize(loP) > 0 && l1 < loP[0] && c1 > loP[0]) score++;
      if(!bull && ArraySize(hiP) > 0 && h1 > hiP[0] && c1 < hiP[0]) score++;
   }
   if(InpRevFalseBreakout)
   {
      if(bull && ArraySize(loP) > 0 && c2 < loP[0] && c1 > loP[0] && c1 > o1) score++;
      if(!bull && ArraySize(hiP) > 0 && c2 > hiP[0] && c1 < hiP[0] && c1 < o1) score++;
   }
   if(InpRevEngulfingPinBar && rng1 > 0.0)
   {
      if(bull && ((c1 > o1 && c2 < o2 && c1 >= o2 && o1 <= c2) || ((MathMin(o1, c1) - l1) >= rng1 * 0.55))) score++;
      if(!bull && ((c1 < o1 && c2 > o2 && c1 <= o2 && o1 >= c2) || ((h1 - MathMax(o1, c1)) >= rng1 * 0.55))) score++;
   }
   if(InpRevBosChoch)
   {
      if(bull && ArraySize(hiP) > 0 && c1 > hiP[0] && c2 <= hiP[0]) score++;
      if(!bull && ArraySize(loP) > 0 && c1 < loP[0] && c2 >= loP[0]) score++;
   }
   if(InpRevFvgConfirm && HasFVG(bull, totalBars)) score++;
   return score;
}

void ComputeStopAndTarget(bool isBuy, double entry, double atrVal, int totalBars, double &sl, double &tp, double &slDist)
{
   double pip = PipSize();
   double minStop = MarketInfo(Symbol(), MODE_STOPLEVEL) * Point;
   sl = 0.0; tp = 0.0; slDist = 0.0;
   if(InpSLMode == 1) slDist = InpSLValue * pip;
   else if(InpSLMode == 2) slDist = atrVal * InpSLValue;
   else if(InpSLMode == 3 && totalBars >= 3)
      slDist = MathAbs(entry - (isBuy ? iLow(Symbol(), InpTimeframe, 1) : iHigh(Symbol(), InpTimeframe, 1))) + 2.0 * Point;
   else if(InpSLMode == 4 && totalBars >= 12)
   {
      int look = MathMin((int)MathMax(5, MathRound(InpSLValue)), totalBars - 2);
      double refP = isBuy ? iLow(Symbol(), InpTimeframe, 1) : iHigh(Symbol(), InpTimeframe, 1);
      for(int i = 2; i <= look; i++)
      {
         double v = isBuy ? iLow(Symbol(), InpTimeframe, i) : iHigh(Symbol(), InpTimeframe, i);
         if(isBuy && v < refP) refP = v;
         if(!isBuy && v > refP) refP = v;
      }
      slDist = MathAbs(entry - refP) + 2.0 * Point;
   }
   if(InpSLMode != 0)
   {
      if(slDist < minStop + Point) slDist = minStop + 5.0 * Point;
      sl = NormalizeDouble(isBuy ? entry - slDist : entry + slDist, Digits);
   }
   double tpDist = 0.0;
   if(InpTPMode == 1) tpDist = InpTPValue * pip;
   else if(InpTPMode == 2 && slDist > 0.0) tpDist = slDist * InpTPValue;
   else if(InpTPMode == 3) tpDist = atrVal * InpTPValue;
   if(tpDist > 0.0)
   {
      if(tpDist < minStop + Point) tpDist = minStop + 5.0 * Point;
      tp = NormalizeDouble(isBuy ? entry + tpDist : entry - tpDist, Digits);
   }
}

void ExecuteSignal(bool isBuy, string reason, double atrVal, int totalBars)
{
   if(g_basketClosing || (InpBasketCooldownSeconds > 0 && g_basketCooldownUntil > 0 && TimeCurrent() < g_basketCooldownUntil))
      return;
   if(InpTPMode == 4) CloseOrdersByType(isBuy ? OP_SELL : OP_BUY);
   if(CountOpenOrders() >= InpMaxOpenOrders) return;
   if((isBuy && InpTradeDirection == 2) || (!isBuy && InpTradeDirection == 1)) return;
   RefreshRates();
   double entry = isBuy ? Ask : Bid;
   double sl = 0.0, tp = 0.0, slDist = 0.0;
   ComputeStopAndTarget(isBuy, entry, atrVal, totalBars, sl, tp, slDist);
   double lots = CalculateLots(slDist);
   string msg = StringFormat("TRENDLINE %s (%s) %s @ %.5f | SL=%.5f TP=%.5f", isBuy ? "BUY" : "SELL", reason, Symbol(), entry, sl, tp);
   if(!InpAutoTrade) EmitAlert("[SIGNALS ONLY] " + msg);
   else
   {
      int tk = OrderSend(Symbol(), isBuy ? OP_BUY : OP_SELL, lots, entry, InpSlippagePoints, sl, tp, "CHX_TL_" + reason, InpMagicNumber, 0, isBuy ? clrGreen : clrRed);
      if(tk > 0) EmitAlert("[EXECUTED] " + msg);
      else Print("OrderSend err=", GetLastError());
   }
}

${renderBasketHelpersMql4()}

int OnInit() { g_lastBarTime = 0; g_basketClosing = false; g_basketCooldownUntil = 0; return(INIT_SUCCEEDED); }

void OnTick()
{
   if(ManageBasketProfit()) return;

   int totalBars = iBars(Symbol(), InpTimeframe);
   if(totalBars < InpSwingLookbackBars + InpSwingPivotStrength + 10) return;
   double atrVal = iATR(Symbol(), InpTimeframe, 14, 1);
   if(atrVal <= 0.0) return;

   datetime curBarTime = iTime(Symbol(), InpTimeframe, 0);
   if(curBarTime == 0 || curBarTime == g_lastBarTime) return;
   g_lastBarTime = curBarTime;

   if(!IsSessionAllowed()) return;
   if(InpMaxSpreadPoints > 0 && MarketInfo(Symbol(), MODE_SPREAD) > InpMaxSpreadPoints) return;

   int hiS[], loS[];
   double hiP[], loP[];
   int nH = FindSwings(true, totalBars, hiS, hiP);
   int nL = FindSwings(false, totalBars, loS, loP);

   double c1 = iClose(Symbol(), InpTimeframe, 1), c2 = iClose(Symbol(), InpTimeframe, 2);
   double h1 = iHigh(Symbol(), InpTimeframe, 1),  l1 = iLow(Symbol(), InpTimeframe, 1);
   double tol = atrVal * InpRetestToleranceAtr;

   if(nH >= 2 && !g_buyWaitRetest)
   {
      double tl1 = 0.0, tl2 = 0.0, slp = 0.0;
      if(GetTrendline(true, hiS, hiP, atrVal, tl1, tl2, slp) && c1 > tl1 && c2 <= tl2)
      { g_buyWaitRetest = true; g_buyAnchorPrice = tl1; g_buySlope = slp; g_buyWaitBars = 0; }
   }
   if(g_buyWaitRetest)
   {
      g_buyWaitBars++;
      double proj = g_buyAnchorPrice + g_buySlope * (double)g_buyWaitBars;
      bool retest = (l1 <= proj + tol && c1 >= proj - tol);
      bool conf   = !InpRequireFvgOrDemandSupply || HasFVG(true, totalBars) || HasRejectionOrZone(true, totalBars, proj, tol);
      if(retest && conf && HasConfirmCandle(true) && CheckHtfBias(true))
      { g_buyWaitRetest = false; ExecuteSignal(true, "BO_Retest", atrVal, totalBars); return; }
      if(g_buyWaitBars > InpMaxRetestBars || c1 < proj - 1.5 * atrVal) g_buyWaitRetest = false;
   }

   if(nL >= 2 && !g_sellWaitRetest)
   {
      double tl1 = 0.0, tl2 = 0.0, slp = 0.0;
      if(GetTrendline(false, loS, loP, atrVal, tl1, tl2, slp) && c1 < tl1 && c2 >= tl2)
      { g_sellWaitRetest = true; g_sellAnchorPrice = tl1; g_sellSlope = slp; g_sellWaitBars = 0; }
   }
   if(g_sellWaitRetest)
   {
      g_sellWaitBars++;
      double proj = g_sellAnchorPrice + g_sellSlope * (double)g_sellWaitBars;
      bool retest = (h1 >= proj - tol && c1 <= proj + tol);
      bool conf   = !InpRequireFvgOrDemandSupply || HasFVG(false, totalBars) || HasRejectionOrZone(false, totalBars, proj, tol);
      if(retest && conf && HasConfirmCandle(false) && CheckHtfBias(false))
      { g_sellWaitRetest = false; ExecuteSignal(false, "BO_Retest", atrVal, totalBars); return; }
      if(g_sellWaitBars > InpMaxRetestBars || c1 > proj + 1.5 * atrVal) g_sellWaitRetest = false;
   }

   int reqConf = (int)MathMax(2, InpRevMinConfluence);
   int bScore = ReversalScore(true, hiP, loP, totalBars);
   int sScore = ReversalScore(false, hiP, loP, totalBars);

   if(InpEnableBasketProfit && InpBasketCloseOpposite && InpAutoTrade)
   {
      int bOpen = 0, bBuy = 0, bSell = 0, bBestTk = -1;
      double bNet = 0.0, bBestP = 0.0;
      GetBasketStats(bOpen, bBuy, bSell, bNet, bBestTk, bBestP);
      if(bBuy > 0 && sScore >= reqConf && sScore > bScore) { CloseBasketPositions("OppositeMomentum", bNet); return; }
      if(bSell > 0 && bScore >= reqConf && bScore > sScore) { CloseBasketPositions("OppositeMomentum", bNet); return; }
   }

   if(IsBasketCooldownActive()) return;

   if(bScore >= reqConf && bScore > sScore && CheckHtfBias(true))
      ExecuteSignal(true, "Rev_" + IntegerToString(bScore) + "c", atrVal, totalBars);
   else if(sScore >= reqConf && sScore > bScore && CheckHtfBias(false))
      ExecuteSignal(false, "Rev_" + IntegerToString(sScore) + "c", atrVal, totalBars);
}
`;
}

function generateDeterministicBuiltinBot(body: Record<string, unknown>): GeneratedBotPayload {
  const cfg = (body.config && typeof body.config === "object"
    ? body.config
    : {}) as Record<string, unknown>;
  const strategyType = cfg.strategyType === "trendline-micro-scalping" ? "trendline-micro-scalping" : "scalping-m1";
  const targetPlatform: "mt5" | "mt4" | "both" =
    body.platform === "mt4" || body.platform === "both" ? body.platform : "mt5";

  const common = readCommonCfg(
    cfg,
    strategyType === "scalping-m1" ? "CHINEXHUB_Scalping_M1" : "CHINEXHUB_Trendline_Retest_M1"
  );

  const includeMq5 = targetPlatform === "mt5" || targetPlatform === "both";
  const includeMq4 = targetPlatform === "mt4" || targetPlatform === "both";

  if (strategyType === "scalping-m1") {
    const s = (cfg.scalpingConfig && typeof cfg.scalpingConfig === "object"
      ? cfg.scalpingConfig
      : {}) as Record<string, unknown>;
    return {
      botName: common.botName,
      strategySummary: `Scalping (M1) Expert Advisor built for ${s.timeframe === "M5" ? "M5" : "M1"} using completed-candle confirmation. Combines EMA ${Number(s.emaFastPeriod) || 20}/${Number(s.emaSlowPeriod) || 50} directional bias and slope, RSI ${Number(s.rsiPeriod) || 14} momentum confirmation, ATR ${Number(s.atrPeriod) || 14} liquidity/spike guards and Stop Loss sizing, Support/Resistance proximity checks, chop filtering, and spread limits (${common.tradingMode === "manual" ? "Signals Only" : "Automatic Execution"}).`,
      keyRules: [
        "Directional Context: EMA 20/50 alignment and rising/falling slope with completed bar close confirmation (not a bare MA crossover).",
        "Momentum Confirmation: RSI 14 must hold inside configured bullish/bearish momentum range and point with direction.",
        "Volatility & Liquidity Filter: ATR 14 gates out dead/low-liquidity markets and extreme spike bars.",
        "Support/Resistance Protection: Blocks BUY entries directly under recent resistance and SELL entries directly above recent support.",
        "Chop & Spread Guard: Skips tangled EMAs, low body-to-range consolidation bars, and spreads above Max Spread.",
        "Entry Confirmation: Requires a completed bullish/bearish momentum candle, engulfing bar, or rejection pin bar.",
        "Execution Mode: Supports Automatic order placement or Manual (Signals Only) alerts with session/day filters.",
      ],
      mq5Code: includeMq5 ? buildScalpingMql5(common, s) : "",
      mq4Code: includeMq4 ? buildScalpingMql4(common, s) : "",
      inputNotes: [
        { name: "InpTimeframe", description: "Execution timeframe (M1 default, optional M5)." },
        { name: "InpAutoTrade", description: "true = Automatic execution, false = Signals Only alerts." },
        { name: "InpEmaFastPeriod / InpEmaSlowPeriod", description: "Directional context EMAs (default 20 / 50)." },
        { name: "InpRsiPeriod / InpRsiBuyMin..Max / InpRsiSellMin..Max", description: "RSI 14 momentum confirmation zones." },
        { name: "InpAtrPeriod / InpMinAtrPoints / InpMaxAtrPoints", description: "ATR volatility bounds & dynamic SL calculation." },
        { name: "InpSRLookbackBars / InpSRBufferPoints", description: "Support/Resistance lookback window and entry proximity buffer." },
        { name: "InpEnableChopFilter / InpRequireCandleConfirm", description: "Choppy market filter and completed candle pattern requirement." },
        { name: "InpMaxSpreadPoints", description: "Spread cap in broker points." },
        { name: "InpEnableBasketProfit / InpBasketTargetType / InpBasketProfitTarget", description: "Enable Basket Profit Management with Fixed USD ($) or Percentage (%) target of account balance (incl. swap & commission)." },
        { name: "InpBasketCloseAll / InpBasketCloseOpposite / InpBasketCooldownSeconds", description: "Close all basket positions (or best leg on hedging), close on opposite momentum, and cooldown timer after closure." },
      ],
      warnings: [
        "M1 scalping is sensitive to broker spreads, commissions, and execution slippage. Verify results on real tick data before using live capital.",
        "No strategy is proven profitable without thorough historical backtesting and demo forward-testing.",
      ],
    };
  }

  const t = (cfg.trendlineConfig && typeof cfg.trendlineConfig === "object"
    ? cfg.trendlineConfig
    : {}) as Record<string, unknown>;
  return {
    botName: common.botName,
    strategySummary: `Trendline Breakout & Retest (M1) price-action Expert Advisor for ${t.timeframe === "M5" ? "M5" : "M1"} (${t.htfConfirmation === "M5" ? "with M5 HTF bias confirmation" : "single-timeframe"}). Identifies swing-based descending/ascending trendlines, waits for a completed breakout close, tracks a multi-bar retest state machine, requires FVG/rejection/demand-supply confirmation, and includes multi-factor reversal detection (liquidity sweeps, false breakouts, engulfing/pin bars, BOS/CHOCH, and FVG confluence).`,
    keyRules: [
      "BUY Setup: Valid descending trendline from swing highs → completed bullish breakout close → retest within tolerance → bullish FVG/rejection/demand → completed bullish confirmation candle.",
      "SELL Setup: Valid ascending trendline from swing lows → completed bearish breakout close → retest within tolerance → bearish FVG/rejection/supply → completed bearish confirmation candle.",
      "Reversal Detection: Scores liquidity sweeps, false breakouts, engulfing/pin bar rejections, BOS/CHOCH structure shifts, and FVG confirmations.",
      "Confluence Gate: Reversal signals require >= 2 independent confirmations (never triggered by a single candle pattern).",
      "Buffer & Data Safety: Validates bar history, ATR values, pivot bounds, and tick/lot specs before every calculation.",
      "Risk & Mode: Respects Buy/Sell/Both, Risk % / Fixed Lot, SL/TP/Trailing, Max Orders, Spread Cap, Sessions, and Automatic vs Signals-Only mode.",
    ],
    mq5Code: includeMq5 ? buildTrendlineMql5(common, t) : "",
    mq4Code: includeMq4 ? buildTrendlineMql4(common, t) : "",
    inputNotes: [
      { name: "InpTimeframe / InpUseHtfConfirmation", description: "M1/M5 execution timeframe and optional M5 direction filter." },
      { name: "InpAutoTrade", description: "true = Automatic orders, false = Signals Only alerts." },
      { name: "InpSwingLookbackBars / InpSwingPivotStrength", description: "Swing-high/low pivot detection parameters." },
      { name: "InpMinTrendlineTouches / InpMaxRetestBars / InpRetestToleranceAtr", description: "Trendline validation and retest state-machine window." },
      { name: "InpRequireFvgOrDemandSupply / InpFvgMinGapPoints", description: "FVG, rejection, or demand/supply confirmation requirement on retest." },
      { name: "InpEnableReversalDetection / InpRevMinConfluence", description: "Multi-factor reversal detection requiring at least 2 confirmations." },
      { name: "InpMaxSpreadPoints", description: "Spread filter in broker points." },
      { name: "InpEnableBasketProfit / InpBasketTargetType / InpBasketProfitTarget", description: "Enable Basket Profit Management with Fixed USD ($) or Percentage (%) target of account balance (incl. swap & commission)." },
      { name: "InpBasketCloseAll / InpBasketCloseOpposite / InpBasketCooldownSeconds", description: "Close all basket positions (or best leg on hedging), close on opposite momentum, and cooldown timer after closure." },
    ],
    warnings: [
      "Price-action trendline and FVG parameters depend heavily on symbol volatility and broker tick feed.",
      "Do not assume profitability — backtest extensively in Strategy Tester and forward-test on a demo account before risking real funds.",
    ],
  };
}

export async function generateBotCode(body: Record<string, unknown>): Promise<GeneratedBotPayload> {
  if (shouldUseDeterministicStrategy(body)) {
    return generateDeterministicBuiltinBot(body);
  }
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
  if (shouldUseDeterministicStrategy(body)) {
    onEvent({ type: "status", message: "Compiling verified strategy logic..." });
    const result = generateDeterministicBuiltinBot(body);
    onEvent({
      type: "progress",
      chars: result.mq5Code.length + result.mq4Code.length,
      message: "Finalizing completed-candle execution & safety checks...",
    });
    return result;
  }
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
If the trader mentions a basket profit / combined profit target (e.g. "close all orders at $15" or "2% basket profit"), set basketProfitEnabled to true, basketProfitTargetType to "percent" or "usd", basketProfitTarget to that number, basketCloseAll to true (unless they request closing partial/best leg), basketCloseOnOppositeMomentum if mentioned, and basketCooldownSeconds if mentioned (default 60). Otherwise set basketProfitEnabled to false, basketProfitTargetType to "usd", basketProfitTarget to 15, basketCloseAll to true, basketCloseOnOppositeMomentum to false, and basketCooldownSeconds to 60.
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
