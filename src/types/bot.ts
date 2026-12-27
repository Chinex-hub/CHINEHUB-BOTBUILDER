export type PlatformTarget = "mt5" | "mt4" | "both";

export type StrategyType =
  | "basic"
  | "classic-grid"
  | "reverse-grid"
  | "hedged-grid"
  | "recovery-zone"
  | "trend-hedging"
  | "range-hedging"
  | "classic-martingale"
  | "anti-martingale";

export type LotMode = "fixed" | "risk-percent" | "balance-ratio";

export type StopLossType = "none" | "fixed-pips" | "atr" | "candle-hl" | "swing-hl";

export type TakeProfitType = "none" | "fixed-pips" | "rr-ratio" | "atr" | "opposite-signal";

export type TrailingType = "none" | "fixed-pips" | "step-trailing" | "atr" | "break-even";

export type AuthorizedOrders = "all" | "buy" | "sell";

export type TradingMode = "automatic" | "manual";

export type TimeFrame = "CURRENT" | "M1" | "M5" | "M15" | "M30" | "H1" | "H4" | "D1" | "W1";

export type IndicatorId =
  | "ma-cross"
  | "rsi"
  | "macd"
  | "bollinger"
  | "stochastic"
  | "atr"
  | "adx"
  | "ichimoku"
  | "psar"
  | "cci"
  | "supertrend"
  | "price-breakout";

export interface SignalRule {
  id: string;
  indicatorId: IndicatorId;
  indicatorName: string;
  timeframe: TimeFrame;
  rule: string;
  parameters: string;
}

export interface BotConfig {
  botName: string;
  symbolHint: string;
  platform: PlatformTarget;
  strategyType: StrategyType;
  lotMode: LotMode;
  lotValue: number;
  maxOrders: number;
  magicNumber: number;
  maxSpreadPoints: number;
  slippagePoints: number;
  // Grid / Martingale / Recovery extras
  gridStepPips: number;
  lotMultiplier: number;
  // Step 2: Trade Management
  stopLossType: StopLossType;
  stopLossParam: string;
  stopLossValue: number;
  takeProfitType: TakeProfitType;
  takeProfitParam: string;
  takeProfitValue: number;
  trailingType: TrailingType;
  trailingValue: number;
  // Step 3: Entry & Exit Rules
  authorizedOrders: AuthorizedOrders;
  entrySignals: SignalRule[];
  closeOnTrendChange: boolean;
  trendFilters: SignalRule[];
  exitSignals: SignalRule[];
  customIdeaNotes: string;
  // Step 4: Other Settings
  tradingMode: TradingMode;
  mobileAlert: boolean;
  emailAlert: boolean;
  soundAlert: boolean;
  startHour: string;
  endHour: string;
  startDay: string;
  endDay: string;
}

export interface InputNote {
  name: string;
  description: string;
}

export interface GeneratedBotResult {
  botName: string;
  strategySummary: string;
  keyRules: string[];
  mq5Code: string;
  mq4Code: string;
  inputNotes: InputNote[];
  warnings: string[];
}

export interface SavedBotRecord {
  id: string;
  name: string;
  platform: PlatformTarget;
  strategyType: StrategyType;
  sourceMode: "visual" | "idea";
  ideaPrompt?: string;
  config?: BotConfig;
  result: GeneratedBotResult;
  createdAt: string;
  updatedAt: string;
}

export type AppView =
  | "home"
  | "builder"
  | "idea"
  | "my-bots"
  | "bot-result"
  | "manual"
  | "support";

export interface ManualArticle {
  id: string;
  title: string;
  category: "Overview" | "Strategies" | "Deployment";
  summary: string;
  sections: Array<{
    heading: string;
    body: string[];
    bullets?: string[];
    codeHint?: string;
  }>;
  presetStrategy?: StrategyType;
}
