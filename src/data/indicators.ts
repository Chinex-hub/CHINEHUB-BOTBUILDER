import type {
  BotConfig,
  IndicatorId,
  ScalpingStrategyConfig,
  SignalRule,
  StrategyType,
  TimeFrame,
  TrendlineScalpingConfig,
} from "../types/bot";

export interface IndicatorDefinition {
  id: IndicatorId;
  name: string;
  shortDesc: string;
  defaultParams: string;
  entryRules: string[];
  trendRules: string[];
  exitRules: string[];
}

export const TIMEFRAMES: TimeFrame[] = [
  "CURRENT",
  "M1",
  "M5",
  "M15",
  "M30",
  "H1",
  "H4",
  "D1",
  "W1",
];

export const DAYS_OF_WEEK = [
  "",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

export const STRATEGY_OPTIONS: Array<{
  id: StrategyType;
  label: string;
  summary: string;
}> = [
  {
    id: "basic",
    label: "Basic Strategy",
    summary: "Single-entry trades opened directly from your indicator signals with clean SL/TP.",
  },
  {
    id: "scalping-m1",
    label: "Scalping (M1)",
    summary:
      "EMA 20/50 directional context, RSI 14 momentum confirmation, ATR 14 volatility & SL, support/resistance checks, chop/spread filtering, and completed candlestick confirmation.",
  },
  {
    id: "trendline-micro-scalping",
    label: "Trendline Breakout & Retest (M1)",
    summary:
      "Swing-based trendline breakout, completed close, retest with FVG/demand-supply confirmation, and multi-factor reversal detection (liquidity sweeps, false breakouts, BOS/CHOCH, engulfing/pin bars).",
  },
  {
    id: "classic-grid",
    label: "Classic Grid Strategy",
    summary: "Places spaced grid orders as price moves against or along the entry direction.",
  },
  {
    id: "reverse-grid",
    label: "Reverse Grid Strategy",
    summary: "Scales into winning momentum by adding orders in the direction of the trend.",
  },
  {
    id: "hedged-grid",
    label: "Hedged Grid Strategy",
    summary: "Combines buy and sell grid layers to balance drawdown in oscillating markets.",
  },
  {
    id: "recovery-zone",
    label: "Recovery Zone Hedging",
    summary: "Opens opposite recovery orders at calculated zone distances to exit at net profit.",
  },
  {
    id: "trend-hedging",
    label: "Trend-Following Hedging",
    summary: "Uses directional hedges while letting the dominant trend position run.",
  },
  {
    id: "range-hedging",
    label: "Range Hedging Strategy",
    summary: "Trades upper and lower boundaries of sideways ranges with symmetric protection.",
  },
  {
    id: "classic-martingale",
    label: "Classic Martingale",
    summary: "Multiplies lot size after a losing trade (strictly capped by Max Open Orders).",
  },
  {
    id: "anti-martingale",
    label: "Anti-Martingale",
    summary: "Increases position size after winning trades to compound trending runs.",
  },
];

export const INDICATORS: IndicatorDefinition[] = [
  {
    id: "ma-cross",
    name: "Moving Average (EMA / SMA)",
    shortDesc: "Trend direction & fast/slow crossover signals",
    defaultParams: "FastPeriod=9, SlowPeriod=21, Method=EMA, Applied=Close",
    entryRules: [
      "Fast MA crosses above Slow MA (Buy) / below Slow MA (Sell)",
      "Price closes above Fast MA (Buy) / below Fast MA (Sell)",
      "Price pulls back and touches Slow MA in trend direction",
    ],
    trendRules: [
      "Price above MA (Buy Only) / Price below MA (Sell Only)",
      "Fast MA above Slow MA (Buy Only) / below (Sell Only)",
      "MA slope rising (Buy Only) / falling (Sell Only)",
    ],
    exitRules: [
      "Opposite MA crossover closes open trade",
      "Price closes back across Fast MA",
    ],
  },
  {
    id: "rsi",
    name: "RSI (Relative Strength Index)",
    shortDesc: "Overbought/oversold momentum & mean reversion",
    defaultParams: "Period=14, BuyLevel=30, SellLevel=70, Applied=Close",
    entryRules: [
      "RSI crosses back above BuyLevel (Buy) / below SellLevel (Sell)",
      "RSI enters below BuyLevel (Buy) / above SellLevel (Sell)",
      "RSI crosses above 50 midline (Buy) / below 50 (Sell)",
    ],
    trendRules: [
      "RSI above 50 (Buy Only) / below 50 (Sell Only)",
      "RSI between 35 and 75 (Avoid extreme exhaustion)",
    ],
    exitRules: [
      "RSI reaches opposite level (70 closes Buy / 30 closes Sell)",
      "RSI crosses 50 midline against position",
    ],
  },
  {
    id: "macd",
    name: "MACD (Histogram & Signal)",
    shortDesc: "Momentum shifts & signal-line crossovers",
    defaultParams: "FastEMA=12, SlowEMA=26, SignalSMA=9, Applied=Close",
    entryRules: [
      "MACD Main crosses above Signal (Buy) / below Signal (Sell)",
      "MACD crosses above zero line (Buy) / below zero line (Sell)",
      "Histogram flips positive (Buy) / negative (Sell)",
    ],
    trendRules: [
      "MACD Main above 0 (Buy Only) / below 0 (Sell Only)",
      "MACD Main above Signal (Buy Only) / below Signal (Sell Only)",
    ],
    exitRules: [
      "Opposite MACD / Signal crossover",
      "MACD histogram flips opposite direction",
    ],
  },
  {
    id: "bollinger",
    name: "Bollinger Bands",
    shortDesc: "Volatility breakouts & band-bounce reversals",
    defaultParams: "Period=20, Deviation=2.0, Shift=0, Applied=Close",
    entryRules: [
      "Price closes below Lower Band then inside (Buy) / Upper (Sell)",
      "Breakout close above Upper Band (Buy) / below Lower Band (Sell)",
      "Candle touches Middle Band pullback in trend",
    ],
    trendRules: [
      "Price above Middle Band (Buy Only) / below (Sell Only)",
      "Band width expanding (Volatility active)",
    ],
    exitRules: [
      "Price touches Middle Band",
      "Price touches opposite Outer Band",
    ],
  },
  {
    id: "stochastic",
    name: "Stochastic Oscillator",
    shortDesc: "%K / %D momentum crossovers in reversal zones",
    defaultParams: "KPeriod=14, DPeriod=3, Slowing=3, BuyLevel=20, SellLevel=80",
    entryRules: [
      "%K crosses above %D below BuyLevel (Buy) / below %D above SellLevel (Sell)",
      "%K crosses above %D anywhere (Buy) / below %D (Sell)",
    ],
    trendRules: [
      "%K above 50 (Buy Only) / below 50 (Sell Only)",
      "%K above %D (Buy Only) / below %D (Sell Only)",
    ],
    exitRules: [
      "%K crosses SellLevel (close Buy) / BuyLevel (close Sell)",
      "Opposite %K / %D cross",
    ],
  },
  {
    id: "atr",
    name: "ATR (Average True Range)",
    shortDesc: "Volatility gating & expansion confirmation",
    defaultParams: "Period=14, MinATRPips=8, MaxATRPips=60",
    entryRules: [
      "ATR expands above MinATRPips on breakout candle",
      "ATR spikes above previous 5-bar average",
    ],
    trendRules: [
      "ATR within MinATRPips and MaxATRPips volatility window",
      "ATR rising above 20-bar average",
    ],
    exitRules: [
      "ATR drops below MinATRPips (Dead market exit)",
      "ATR spikes beyond MaxATRPips (Extreme volatility exit)",
    ],
  },
  {
    id: "adx",
    name: "ADX (Directional Index)",
    shortDesc: "Trend strength & +DI / -DI directional crosses",
    defaultParams: "Period=14, MinStrength=25",
    entryRules: [
      "+DI crosses above -DI while ADX > MinStrength (Buy) / opposite (Sell)",
      "ADX crosses above MinStrength with +DI > -DI (Buy) / -DI > +DI (Sell)",
    ],
    trendRules: [
      "ADX > MinStrength and +DI > -DI (Buy Only) / -DI > +DI (Sell Only)",
      "ADX > MinStrength (Only trade trending markets)",
    ],
    exitRules: [
      "ADX falls below MinStrength",
      "+DI and -DI reverse crossover",
    ],
  },
  {
    id: "ichimoku",
    name: "Ichimoku Kinko Hyo",
    shortDesc: "Cloud bias, Tenkan/Kijun cross & trend clarity",
    defaultParams: "Tenkan=9, Kijun=26, SenkouB=52",
    entryRules: [
      "Tenkan crosses above Kijun above Cloud (Buy) / below Cloud (Sell)",
      "Price breaks and closes above Kumo Cloud (Buy) / below (Sell)",
    ],
    trendRules: [
      "Price above Kumo Cloud (Buy Only) / below Cloud (Sell Only)",
      "Tenkan above Kijun (Buy Only) / below (Sell Only)",
    ],
    exitRules: [
      "Opposite Tenkan / Kijun cross",
      "Price closes inside Kumo Cloud",
    ],
  },
  {
    id: "psar",
    name: "Parabolic SAR",
    shortDesc: "Stop-and-reverse dots for trend continuation",
    defaultParams: "Step=0.02, Maximum=0.20",
    entryRules: [
      "SAR flips below candle (Buy) / flips above candle (Sell)",
    ],
    trendRules: [
      "SAR dots below price (Buy Only) / above price (Sell Only)",
    ],
    exitRules: [
      "SAR flips to opposite side of candle",
    ],
  },
  {
    id: "cci",
    name: "CCI (Commodity Channel Index)",
    shortDesc: "Cyclical breakouts & -100 / +100 reversals",
    defaultParams: "Period=20, BuyLevel=-100, SellLevel=100, Applied=Typical",
    entryRules: [
      "CCI crosses above -100 (Buy) / below +100 (Sell)",
      "CCI breaks above +100 momentum (Buy) / below -100 (Sell)",
    ],
    trendRules: [
      "CCI above 0 (Buy Only) / below 0 (Sell Only)",
    ],
    exitRules: [
      "CCI crosses opposite threshold (+100 / -100)",
    ],
  },
  {
    id: "supertrend",
    name: "SuperTrend (ATR Inline)",
    shortDesc: "Volatility-adaptive trend flip signals",
    defaultParams: "ATRPeriod=10, Multiplier=3.0",
    entryRules: [
      "SuperTrend flips bullish green (Buy) / bearish red (Sell)",
    ],
    trendRules: [
      "SuperTrend is bullish (Buy Only) / bearish (Sell Only)",
    ],
    exitRules: [
      "SuperTrend flips opposite direction",
    ],
  },
  {
    id: "price-breakout",
    name: "Price Action / Range Breakout",
    shortDesc: "Donchian high/low & previous bar breakouts",
    defaultParams: "LookbackBars=20, BufferPips=2.0",
    entryRules: [
      "Close breaks above highest high of LookbackBars (Buy) / lowest low (Sell)",
      "Current bar breaks previous candle high (Buy) / low (Sell)",
    ],
    trendRules: [
      "Price above mid-point of LookbackBars channel (Buy Only) / below (Sell Only)",
    ],
    exitRules: [
      "Price breaks opposite short-term swing high/low",
    ],
  },
];

export function getIndicatorDef(id: IndicatorId): IndicatorDefinition {
  return INDICATORS.find((item) => item.id === id) ?? INDICATORS[0];
}

export function createSignalRule(
  indicatorId: IndicatorId,
  kind: "entry" | "trend" | "exit",
  timeframe: TimeFrame = "CURRENT"
): SignalRule {
  const def = getIndicatorDef(indicatorId);
  const rules =
    kind === "entry" ? def.entryRules : kind === "trend" ? def.trendRules : def.exitRules;
  return {
    id: `${kind}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    indicatorId: def.id,
    indicatorName: def.name,
    timeframe,
    rule: rules[0],
    parameters: def.defaultParams,
  };
}

export const DEFAULT_SCALPING_CONFIG: ScalpingStrategyConfig = {
  timeframe: "M1",
  emaFastPeriod: 20,
  emaSlowPeriod: 50,
  rsiPeriod: 14,
  rsiBuyMin: 52,
  rsiBuyMax: 72,
  rsiSellMin: 28,
  rsiSellMax: 48,
  atrPeriod: 14,
  minAtrPoints: 15,
  maxAtrPoints: 300,
  srLookbackBars: 40,
  srBufferPoints: 20,
  chopFilterEnabled: true,
  requireCandleConfirmation: true,
  minCandleBodyPercent: 45,
};

export const DEFAULT_TRENDLINE_CONFIG: TrendlineScalpingConfig = {
  timeframe: "M1",
  htfConfirmation: "M5",
  swingLookbackBars: 80,
  swingPivotStrength: 3,
  minTrendlineTouches: 2,
  maxRetestBars: 15,
  retestToleranceAtr: 0.35,
  requireFvgOrDemandSupply: true,
  fvgMinGapPoints: 10,
  requireConfirmationCandle: true,
  enableReversalDetection: true,
  reversalLiquiditySweep: true,
  reversalFalseBreakout: true,
  reversalEngulfingPinBar: true,
  reversalBosChoch: true,
  reversalFvgConfirm: true,
  reversalMinConfluence: 2,
};

export const DEFAULT_BOT_CONFIG: BotConfig = {
  botName: "EMA_RSI_TrendBot",
  symbolHint: "EURUSD",
  platform: "both",
  strategyType: "basic",
  lotMode: "risk-percent",
  lotValue: 1.0,
  maxOrders: 1,
  magicNumber: 202601,
  maxSpreadPoints: 25,
  slippagePoints: 10,
  gridStepPips: 20,
  lotMultiplier: 1.5,
  stopLossType: "atr",
  stopLossParam: "Coef x ATR",
  stopLossValue: 1.5,
  takeProfitType: "rr-ratio",
  takeProfitParam: "Coef x SL",
  takeProfitValue: 2.0,
  trailingType: "none",
  trailingValue: 20,
  basketProfitEnabled: false,
  basketProfitTargetType: "usd",
  basketProfitTarget: 15,
  basketCloseAll: true,
  basketCloseOnOppositeMomentum: false,
  basketCooldownSeconds: 60,
  authorizedOrders: "all",
  entrySignals: [],
  closeOnTrendChange: false,
  trendFilters: [],
  exitSignals: [],
  customIdeaNotes: "",
  tradingMode: "automatic",
  mobileAlert: false,
  emailAlert: false,
  soundAlert: false,
  startHour: "",
  endHour: "",
  startDay: "",
  endDay: "",
  scalpingConfig: DEFAULT_SCALPING_CONFIG,
  trendlineConfig: DEFAULT_TRENDLINE_CONFIG,
};

export const SAMPLE_IDEA_PROMPTS: Array<{
  title: string;
  platform: "mt5" | "mt4" | "both";
  prompt: string;
}> = [
  {
    title: "Gold (XAUUSD) M5 EMA Scalper",
    platform: "mt5",
    prompt:
      "Build an MT5 scalping bot for XAUUSD on M5. Enter Buy when EMA 9 crosses above EMA 21 while RSI(14) is between 50 and 68 and price is above H1 EMA 200. Enter Sell on the exact opposite. Risk 1% per trade, stop loss at 1.5x ATR(14), take profit at 2x SL, break-even stop after 1R, max spread 35 points, and trade only London/New York hours (07:00 to 20:00 server time).",
  },
  {
    title: "EURUSD Bollinger Mean Reversion",
    platform: "both",
    prompt:
      "Create an Expert Advisor for EURUSD on M15 that buys when a candle closes outside the lower Bollinger Band (20, 2.0) and the next candle closes back inside with RSI(14) crossing above 30. Sell symmetrically on the upper band. Fixed 0.10 lot, 15-pip stop loss, exit at the middle Bollinger Band or 30-pip take profit, Monday to Friday only, with push notifications on entry.",
  },
  {
    title: "GBPJPY Breakout with Trailing Stop",
    platform: "mt4",
    prompt:
      "Build an MT4 breakout bot on M30 that trades breakouts of the last 20-bar high/low range when ADX(14) is above 25. Use a 2-pip buffer, stop loss at the opposite 10-bar swing, no fixed take profit, and an ATR(14) trailing stop (2.0x multiplier) to ride strong trend moves. Risk 0.75% per trade, max 1 open order.",
  },
  {
    title: "Range Recovery Zone Grid",
    platform: "mt5",
    prompt:
      "Design an MT5 Recovery Zone Hedging bot triggered by Stochastic (14,3,3) oversold/overbought crossovers with H4 ADX below 22 so it only enters ranging markets. Use 0.02 initial lot, 25-pip recovery zone width, 1.4x recovery multiplier, maximum 5 orders total, and close the basket together when combined profit reaches $15.",
  },
];

export function strategyLabel(id: StrategyType): string {
  return STRATEGY_OPTIONS.find((s) => s.id === id)?.label ?? id;
}

export function buildPresetSetFile(code: string, botName: string): string {
  const lines: string[] = [
    `; CHINEXHUB MetaTrader Input Preset`,
    `; Bot: ${botName}`,
    `; Load via EA Inputs tab -> Load button in MT5/MT4`,
    ``,
  ];
  const regex = /^\s*(?:input|extern)\s+[\w]+\s+(\w+)\s*=\s*([^;]+);/gm;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(code)) !== null) {
    const paramName = match[1].trim();
    const rawValue = match[2].trim().replace(/^["']|["']$/g, "");
    lines.push(`${paramName}=${rawValue}`);
  }
  return lines.join("\n");
}
