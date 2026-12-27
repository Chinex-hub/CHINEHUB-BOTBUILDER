import "dotenv/config";
import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function resolvePort(): number {
  const portFlagIdx = process.argv.indexOf("--port");
  if (portFlagIdx !== -1 && process.argv[portFlagIdx + 1]) {
    const parsed = Number(process.argv[portFlagIdx + 1]);
    if (Number.isInteger(parsed) && parsed > 0) return parsed;
  }
  const envPort = Number(process.env.PORT);
  const nginxPort = Number(process.env.NGINX_PORT);
  if (Number.isInteger(envPort) && envPort > 0 && envPort !== nginxPort) {
    return envPort;
  }
  return Number(process.env.DEFAULT_APP_PORT) || 3000;
}

const PORT = resolvePort();
const isProd = process.env.NODE_ENV === "production";

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

const MODEL_NAME = "gemini-helium";

function extractApiError(err: unknown): { status: number; message: string } {
  const e = err as { status?: number; message?: string; code?: number };
  const rawMessage = e?.message || "Unexpected server error while generating trading bot code.";

  if (/API_KEY_INVALID|PERMISSION_DENIED/i.test(rawMessage) || e?.status === 401 || e?.status === 403) {
    return {
      status: 403,
      message: "Gemini API key is missing or invalid. Please check your key in Settings > Secrets.",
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

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "2mb" }));

  // Health check
  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  // Generate complete MT5 (.mq5) and/or MT4 (.mq4) Expert Advisor code
  app.post("/api/bots/generate", async (req, res) => {
    try {
      const { mode, config, idea, platform, botName } = req.body ?? {};

      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({
          error: "GEMINI_API_KEY is not configured on the server. Please add it in Settings > Secrets.",
        });
        return;
      }

      const targetPlatform: "mt5" | "mt4" | "both" =
        platform === "mt4" || platform === "both" ? platform : "mt5";

      const systemInstruction = `You are a senior quantitative MQL5 and MQL4 Expert Advisor developer.
Generate clean, well-structured, self-contained, compilable MetaTrader Expert Advisor source code that follows strict best practices:

For MQL5 (.mq5):
- Include #property copyright, #property version "1.00", #property description, and #include <Trade\\Trade.mqh>.
- Instantiate CTrade trade; and configure trade.SetExpertMagicNumber(InpMagicNumber) and trade.SetDeviationInPoints(InpSlippage) inside OnInit().
- Expose clean input parameters prefixed with Inp (lot size / risk %, magic number, max spread, SL/TP, trailing stop, indicator periods, trading hours/days, alerts).
- Create indicator handles (iMA, iRSI, iMACD, iBands, iStochastic, iATR, iADX, iIchimoku, iSAR, iCCI) in OnInit(), validate against INVALID_HANDLE, release them with IndicatorRelease() in OnDeinit().
- Use CopyBuffer() and check returned counts before accessing arrays. Use ArraySetAsSeries(..., true) where indexing bar 1 / bar 2.
- Evaluate entry signals on closed bars (new bar detection via iTime(_Symbol, PERIOD_CURRENT, 0)) so the bot does not spam duplicate orders on every tick.
- Properly compute pip factor (_Digits == 3 || _Digits == 5 ? 10 * _Point : _Point), normalize prices via NormalizeDouble(price, _Digits), normalize volume against SYMBOL_VOLUME_MIN, SYMBOL_VOLUME_MAX, SYMBOL_VOLUME_STEP.
- Handle Risk % lot sizing safely using ACCOUNT_BALANCE, SYMBOL_TRADE_TICK_VALUE, SYMBOL_TRADE_TICK_SIZE (with fallback guard against divide-by-zero).
- Implement every requested strategy mechanism honestly (Grid spacing, Martingale multiplier capped by MaxOrders, Recovery Zone hedging levels, Break-Even, ATR/Fixed Trailing Stop, Trading Hours/Days filter, Close on Trend Change, Mobile Push via SendNotification, Email via SendMail, Sound via PlaySound).
- Never use pseudocode, placeholders, or TODO comments. Write complete working code.
- Check platform requirement: if platform is "mt5", set mq4Code to ""; if "mt4", set mq5Code to ""; if "both", generate BOTH complete files.

For MQL4 (.mq4):
- Include #property strict, #property copyright, #property version "1.00", #property description.
- Use native MQL4 functions (iMA, iRSI, iMACD, iBands, iStochastic, iATR, iADX, iIchimoku, iSAR, iCCI, OrderSend, OrderSelect, OrderModify, OrderClose, OrderDelete, RefreshRates).
- Filter all orders strictly by Symbol() and InpMagicNumber.
- Loop backward (for int i = OrdersTotal() - 1; i >= 0; i--) when modifying or closing orders.
- Always check return values of OrderSend/OrderModify/OrderClose and print helpful diagnostics on error.
- Use the exact same input parameter logic, risk controls, new-bar detection, trading hours/days, and alerts.

Return valid JSON matching the schema.`;

      const userPrompt =
        mode === "idea"
          ? `Create a complete trading bot Expert Advisor from this trader's idea:

Bot Name Preference: ${botName || "Auto-generate a clean descriptive name"}
Target Platform: ${targetPlatform.toUpperCase()} (${
              targetPlatform === "both"
                ? "Generate BOTH complete .mq5 and .mq4 files"
                : targetPlatform === "mt5"
                  ? "Generate complete .mq5 only (set mq4Code to empty string)"
                  : "Generate complete .mq4 only (set mq5Code to empty string)"
            })

Trader's Idea:
${String(idea || "").trim()}

Design sensible professional defaults for anything the trader didn't specify (magic number, spread filter, slippage, safe risk %, new-bar execution, clean stop loss / take profit).`
          : `Create a complete trading bot Expert Advisor strictly implementing this visual 4-step configuration:

Target Platform: ${targetPlatform.toUpperCase()} (${
              targetPlatform === "both"
                ? "Generate BOTH complete .mq5 and .mq4 files"
                : targetPlatform === "mt5"
                  ? "Generate complete .mq5 only (set mq4Code to empty string)"
                  : "Generate complete .mq4 only (set mq5Code to empty string)"
            })

Configuration JSON:
${JSON.stringify(config, null, 2)}

${idea && String(idea).trim() ? `Additional custom trading idea / nuance requested by the user:\n${String(idea).trim()}` : ""}

Implement EVERY entry signal (combined with AND logic across multiple entry signals), trend filter, exit signal, stop loss mode, take profit mode, trailing stop mode, strategy type, trading mode (if manual, generate alerts & chart signals without sending orders), alerts, trading hours, and trading days accurately in the MQL code.`;

      const interaction = await ai.interactions.create({
        model: MODEL_NAME,
        system_instruction: systemInstruction,
        input: userPrompt,
        store: false,
        generation_config: { thinking_level: "medium" },
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: generateBotSchema,
        },
      });

      const result = parseJsonResponse<{
        botName: string;
        strategySummary: string;
        keyRules: string[];
        mq5Code: string;
        mq4Code: string;
        inputNotes: Array<{ name: string; description: string }>;
        warnings: string[];
      }>(interaction.output_text);

      res.json(result);
    } catch (err) {
      console.error("[/api/bots/generate]", err);
      const { status, message } = extractApiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Parse a plain-English idea into structured Step 1–4 builder configuration
  app.post("/api/bots/parse-idea", async (req, res) => {
    try {
      const { idea } = req.body ?? {};
      if (!idea || !String(idea).trim()) {
        res.status(400).json({ error: "Please describe your trading bot idea first." });
        return;
      }

      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({
          error: "GEMINI_API_KEY is not configured on the server. Please add it in Settings > Secrets.",
        });
        return;
      }

      const interaction = await ai.interactions.create({
        model: MODEL_NAME,
        system_instruction: `You convert a trader's plain-English forex/crypto/gold bot idea into structured visual builder parameters for a 4-step MT4/MT5 bot configurator.
Use only the allowed enum IDs. Write clear human-readable "rule" descriptions (e.g., "Fast EMA crosses above Slow EMA (Buy) / below (Sell)") and exact parameter strings (e.g., "FastPeriod=9, SlowPeriod=21, Method=EMA, Applied=Close").
If the user mentions no platform, default to "both". If no stop loss is mentioned, pick a sensible default like ATR 1.5x or fixed pips. Provide a brief 1-2 sentence explanation of how you mapped the idea.`,
        input: `Trader idea:\n${String(idea).trim()}`,
        store: false,
        generation_config: { thinking_level: "low" },
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: parseIdeaSchema,
        },
      });

      const parsed = parseJsonResponse(interaction.output_text);
      res.json(parsed);
    } catch (err) {
      console.error("[/api/bots/parse-idea]", err);
      const { status, message } = extractApiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Refine existing generated MQL5/MQL4 code via natural-language instructions
  app.post("/api/bots/refine", async (req, res) => {
    try {
      const { botName, platform, mq5Code, mq4Code, instruction } = req.body ?? {};
      if (!instruction || !String(instruction).trim()) {
        res.status(400).json({ error: "Please enter a modification instruction." });
        return;
      }

      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({
          error: "GEMINI_API_KEY is not configured on the server. Please add it in Settings > Secrets.",
        });
        return;
      }

      const interaction = await ai.interactions.create({
        model: MODEL_NAME,
        system_instruction: `You are a senior MQL5 and MQL4 engineer updating an existing Expert Advisor.
Apply the requested modification cleanly while preserving all existing working logic, inputs, magic number filtering, normalization, and handle cleanup.
Only populate mq5Code if existing mq5Code was provided (or platform is mt5/both). Only populate mq4Code if existing mq4Code was provided (or platform is mt4/both).
Summarize the exact changes made in strategySummary and keyRules.`,
        input: `Bot Name: ${botName}
Target Platform: ${platform}

Requested Change:
${String(instruction).trim()}

Existing MQL5 Code:
${mq5Code || "(none)"}

Existing MQL4 Code:
${mq4Code || "(none)"}`,
        store: false,
        generation_config: { thinking_level: "medium" },
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: generateBotSchema,
        },
      });

      const updated = parseJsonResponse(interaction.output_text);
      res.json(updated);
    } catch (err) {
      console.error("[/api/bots/refine]", err);
      const { status, message } = extractApiError(err);
      res.status(status).json({ error: message });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.use((req, res, next) => {
      if (req.path.startsWith("/api/")) {
        next();
        return;
      }
      const indexFile = path.join(distPath, "index.html");
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send("Build output not found. Run npm run build first.");
      }
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`CHINEXHUB server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
