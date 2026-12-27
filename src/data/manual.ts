import type { ManualArticle } from "../types/bot";

export const MANUAL_ARTICLES: ManualArticle[] = [
  {
    id: "what-is",
    title: "What is CHINEXHUB",
    category: "Overview",
    summary:
      "CHINEXHUB turns technical indicator rules or plain-English trading ideas into downloadable MetaTrader 5 (.mq5) and MetaTrader 4 (.mq4) Expert Advisors.",
    sections: [
      {
        heading: "How It Works",
        body: [
          "Instead of writing MQL4 or MQL5 syntax by hand, you configure your money management, trade management, entry/exit indicators, and trading schedule in four guided steps—or type your idea directly in natural language.",
          "Our engine generates self-contained, readable Expert Advisor source files complete with input parameters, magic number isolation, spread protection, and broker tick/lot normalization.",
        ],
        bullets: [
          "Visual 4-Step Builder with 12 built-in technical indicators and multi-timeframe rules",
          "AI Idea Composer that converts plain-English strategies straight into MQL5 / MQL4 code",
          "Instant downloads for .mq5, .mq4, .set preset files, and step-by-step installation checklists",
          "Follow-up refinement bar to adjust stops, filters, or lot sizing after generation",
        ],
      },
      {
        heading: "Automatic vs. Manual Signal Mode",
        body: [
          "Choose AUTOMATIC mode in Step 4 to place live orders directly through MetaTrader, or choose MANUAL mode to keep full discretion while receiving desktop sound alerts, email notices, and mobile push notifications whenever your entry conditions align.",
        ],
      },
    ],
  },
  {
    id: "how-to-create",
    title: "How to Create a Bot",
    category: "Overview",
    summary:
      "Walk through the four configuration steps—or start from a plain-English idea and refine it visually.",
    sections: [
      {
        heading: "Option A: Use the 4-Step Indicator Builder",
        body: [
          "Open Create New Bot from the left sidebar to configure each layer of your Expert Advisor:",
        ],
        bullets: [
          "Step 1 — Platform & Money Management: Pick MT5, MT4, or Both, choose your strategy architecture, and define lot sizing, max orders, magic number, and max spread.",
          "Step 2 — Trade Management: Set Stop Loss (fixed pips, ATR multiple, candle H/L, or swing), Take Profit (R:R ratio, fixed pips, ATR, or opposite signal), and optional Trailing Stop / Break-Even.",
          "Step 3 — Entry & Exit Rules: Add one or more entry indicators (combined with AND logic), optional higher-timeframe Trend Filters, and custom Exit Signals.",
          "Step 4 — Other Settings: Select Automatic or Manual mode, alerts, trading hours, trading days, and name your bot before clicking Build the Bot.",
        ],
      },
      {
        heading: "Option B: Start From an Idea",
        body: [
          "Open AI Idea to Bot and describe your concept in everyday language—for example: 'Buy EURUSD M15 when EMA 9 crosses above EMA 21 with RSI under 65 and risk 1% per trade.' You can generate the code immediately or click Auto-Fill Visual Builder to inspect and edit every rule first.",
        ],
      },
    ],
  },
  {
    id: "basic-strategy",
    title: "Basic Strategy",
    category: "Strategies",
    summary: "Direct single-entry execution driven by your indicator signals with clean risk limits.",
    presetStrategy: "basic",
    sections: [
      {
        heading: "Core Behavior",
        body: [
          "The Basic Strategy opens one position per valid entry signal (subject to Max Open Orders) with a defined Stop Loss and Take Profit. It avoids averaging down or lot multiplication, making it the cleanest foundation for trend-following, breakout, and mean-reversion EAs.",
        ],
        bullets: [
          "Ideal for beginners and prop-firm drawdown limits",
          "Supports Risk % position sizing accurately when Stop Loss is enabled",
          "Pairs well with ATR Stop Loss and 1:1.5 to 1:3 Risk/Reward ratios",
        ],
      },
    ],
  },
  {
    id: "classic-grid",
    title: "Classic Grid Strategy",
    category: "Strategies",
    summary: "Places spaced grid orders as price moves away from the initial entry level.",
    presetStrategy: "classic-grid",
    sections: [
      {
        heading: "Core Behavior",
        body: [
          "After an initial signal triggers the first order, the bot opens additional same-direction positions at fixed pip intervals (Grid Step) if price moves against the trade, aiming to close the entire basket at a combined profit target.",
        ],
        bullets: [
          "Always cap Max Open Orders conservatively (e.g., 4 to 8 layers)",
          "Best paired with a ranging market filter such as ADX below 25",
          "Always forward-test on a demo account before risking live equity",
        ],
      },
    ],
  },
  {
    id: "reverse-grid",
    title: "Reverse Grid Strategy",
    category: "Strategies",
    summary: "Pyramids into winning positions by adding orders as price moves in your favor.",
    presetStrategy: "reverse-grid",
    sections: [
      {
        heading: "Core Behavior",
        body: [
          "Unlike averaging down, a Reverse Grid adds positions when momentum confirms your direction. It pairs naturally with break-even stops and trailing stops to protect accumulated profits.",
        ],
        bullets: [
          "Captures extended trends on pairs like XAUUSD, GBPJPY, and indices",
          "Capped risk per layer when combined with trailing protection",
        ],
      },
    ],
  },
  {
    id: "hedged-grid",
    title: "Hedged Grid Strategy",
    category: "Strategies",
    summary: "Maintains balanced buy and sell grid layers across oscillating price swings.",
    presetStrategy: "hedged-grid",
    sections: [
      {
        heading: "Core Behavior",
        body: [
          "Designed for sideways markets, a Hedged Grid works both sides of a price zone and manages net basket exposure. Note that hedging accounts are required on MetaTrader 5 (non-netting).",
        ],
      },
    ],
  },
  {
    id: "recovery-zone",
    title: "Recovery Zone Hedging",
    category: "Strategies",
    summary: "Opens opposite recovery orders at zone boundaries to exit a losing setup at net break-even or profit.",
    presetStrategy: "recovery-zone",
    sections: [
      {
        heading: "Core Behavior",
        body: [
          "When an initial trade moves against entry by the specified Recovery Zone width, the bot places an opposite hedge order sized by the Lot Multiplier. Price breaking out of the zone in either direction allows the combined basket to close in net profit.",
        ],
        bullets: [
          "Requires a MetaTrader 5 Hedging account or MetaTrader 4",
          "Use tight Max Open Orders caps to prevent runaway margin usage during prolonged consolidations",
        ],
      },
    ],
  },
  {
    id: "trend-hedging",
    title: "Trend-Following Hedging",
    category: "Strategies",
    summary: "Protects a primary trend position with temporary counter-hedges during pullbacks.",
    presetStrategy: "trend-hedging",
    sections: [
      {
        heading: "Core Behavior",
        body: [
          "Uses a higher-timeframe Trend Filter (such as H4 EMA 200) to anchor the primary directional trade while managing short-term pullbacks using hedged entries.",
        ],
      },
    ],
  },
  {
    id: "range-hedging",
    title: "Range Hedging Strategy",
    category: "Strategies",
    summary: "Buys support and sells resistance bands with symmetric hedge protection.",
    presetStrategy: "range-hedging",
    sections: [
      {
        heading: "Core Behavior",
        body: [
          "Combines Bollinger Bands or Stochastic oversold/overbought rules with low-ADX filtering to harvest price oscillation between well-defined highs and lows.",
        ],
      },
    ],
  },
  {
    id: "classic-martingale",
    title: "Classic Martingale",
    category: "Strategies",
    summary: "Multiplies lot size after a losing trade to recover drawdown on the next winner.",
    presetStrategy: "classic-martingale",
    sections: [
      {
        heading: "Risk Notice",
        body: [
          "Martingale sizing increases lot exposure exponentially after consecutive losses. Always keep your starting lot small, cap Max Open Orders (and consecutive multiplier steps), and test worst-case historical losing streaks in Strategy Tester.",
        ],
        bullets: [
          "Typical conservative multiplier: 1.25x to 1.5x (rather than 2.0x)",
          "Always verify broker maximum lot and free margin requirements",
        ],
      },
    ],
  },
  {
    id: "anti-martingale",
    title: "Anti-Martingale",
    category: "Strategies",
    summary: "Increases lot size after winning trades and resets back to base lot after a loss.",
    presetStrategy: "anti-martingale",
    sections: [
      {
        heading: "Core Behavior",
        body: [
          "Anti-Martingale compounds winning streaks while immediately shrinking exposure back to base size during cold periods. It avoids the tail risk of doubling down during drawdowns.",
        ],
      },
    ],
  },
  {
    id: "how-to-install",
    title: "How to Install a Bot",
    category: "Deployment",
    summary:
      "Exact step-by-step instructions to compile and run your downloaded .mq5 (MT5) or .mq4 (MT4) Expert Advisor.",
    sections: [
      {
        heading: "Installing in MetaTrader 5 (MT5)",
        body: [
          "Download the .mq5 source file (and optional .set preset file) from CHINEXHUB.",
        ],
        bullets: [
          "1. Open MetaTrader 5 and click File → Open Data Folder.",
          "2. Navigate to MQL5 → Experts and paste your downloaded .mq5 file.",
          "3. Return to MT5 and press F4 to open MetaEditor.",
          "4. In MetaEditor's Navigator panel, expand Experts and double-click your .mq5 file.",
          "5. Press F7 (or click Compile). Confirm the Errors tab at the bottom shows 0 errors.",
          "6. Back in MT5, right-click Expert Advisors in Navigator → Refresh.",
          "7. Drag your bot onto the desired chart (e.g., EURUSD M15), check 'Allow Algo Trading' under Common, and click Load in Inputs if using a .set preset.",
          "8. Click the top toolbar 'Algo Trading' button so it turns active/green.",
        ],
        codeHint: "Data Folder Path: ...\\MQL5\\Experts\\YourBotName.mq5",
      },
      {
        heading: "Installing in MetaTrader 4 (MT4)",
        body: [
          "Download the .mq4 source file (and optional .set preset file) from CHINEXHUB.",
        ],
        bullets: [
          "1. Open MetaTrader 4 and click File → Open Data Folder.",
          "2. Navigate to MQL4 → Experts and paste your downloaded .mq4 file.",
          "3. Press F4 to open MetaEditor, open your .mq4 file, and press F7 to Compile.",
          "4. Back in MT4, right-click Expert Advisors → Refresh.",
          "5. Drag the EA onto your chart, enable 'Allow live trading' under Common, and click OK.",
          "6. Click the top toolbar 'AutoTrading' button to enable execution.",
        ],
        codeHint: "Data Folder Path: ...\\MQL4\\Experts\\YourBotName.mq4",
      },
      {
        heading: "Before Trading Live",
        body: [
          "Always run your compiled bot inside MetaTrader's Strategy Tester (Ctrl+R) and forward-test on a demo account for at least 2 weeks to confirm lot sizing, broker stop-level distances, and symbol suffixes (such as XAUUSD.m or EURUSDpro).",
        ],
      },
    ],
  },
  {
    id: "how-to-signals",
    title: "How to Receive Signals",
    category: "Deployment",
    summary:
      "Configure MetaTrader Mobile Push notifications, Email alerts, and desktop Sound alerts.",
    sections: [
      {
        heading: "Mobile Push Notifications (iOS & Android)",
        body: [
          "Enable 'Mobile Alert' in Step 4 when building your bot, then link your phone inside MetaTrader:",
        ],
        bullets: [
          "1. Open the MetaTrader 4 or 5 mobile app → Settings → Messages and copy your MetaQuotes ID.",
          "2. On desktop MetaTrader, go to Tools → Options → Notifications.",
          "3. Check 'Enable Push Notifications', paste your MetaQuotes ID, and click Test.",
        ],
      },
      {
        heading: "Email & Sound Alerts",
        body: [
          "For Email alerts, configure your SMTP server inside Tools → Options → Email in desktop MetaTrader. Sound alerts play immediately inside MetaTrader with no extra setup.",
        ],
      },
    ],
  },
];
