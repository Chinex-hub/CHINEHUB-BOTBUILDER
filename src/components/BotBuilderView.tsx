import { useState } from "react";
import { Loader2, Pencil, PlusCircle, RotateCcw, Settings, Sparkles, Trash2 } from "lucide-react";
import {
  DAYS_OF_WEEK,
  DEFAULT_SCALPING_CONFIG,
  DEFAULT_TRENDLINE_CONFIG,
  STRATEGY_OPTIONS,
} from "../data/indicators";
import type {
  AuthorizedOrders,
  BotConfig,
  LotMode,
  PlatformTarget,
  SignalRule,
  StopLossType,
  StrategyType,
  TakeProfitType,
  TrailingType,
} from "../types/bot";
import { HelpTooltip } from "./HelpTooltip";
import { SignalModal } from "./SignalModal";
import { StrategySettingsPanel } from "./StrategySettingsPanel";

interface BotBuilderViewProps {
  config: BotConfig;
  isGenerating: boolean;
  statusText?: string;
  error: string | null;
  editingBotName?: string | null;
  onChange: (next: BotConfig) => void;
  onReset: () => void;
  onCancelEditing?: () => void;
  onGenerate: () => void;
  onSaveAsNew?: () => void;
  onSwitchToIdea: () => void;
}

const GRID_STRATEGIES: StrategyType[] = [
  "classic-grid",
  "reverse-grid",
  "hedged-grid",
  "recovery-zone",
  "trend-hedging",
  "range-hedging",
];

const MULTIPLIER_STRATEGIES: StrategyType[] = [
  "classic-grid",
  "hedged-grid",
  "recovery-zone",
  "classic-martingale",
  "anti-martingale",
];

export function BotBuilderView({
  config,
  isGenerating,
  statusText,
  error,
  editingBotName,
  onChange,
  onReset,
  onCancelEditing,
  onGenerate,
  onSaveAsNew,
  onSwitchToIdea,
}: BotBuilderViewProps) {
  const [modalState, setModalState] = useState<{
    open: boolean;
    kind: "entry" | "trend" | "exit";
    editing: SignalRule | null;
  }>({ open: false, kind: "entry", editing: null });

  function update<K extends keyof BotConfig>(key: K, value: BotConfig[K]) {
    onChange({ ...config, [key]: value });
  }

  function openAddModal(kind: "entry" | "trend" | "exit") {
    setModalState({ open: true, kind, editing: null });
  }

  function openEditModal(kind: "entry" | "trend" | "exit", rule: SignalRule) {
    setModalState({ open: true, kind, editing: rule });
  }

  function handleSaveSignal(rule: SignalRule) {
    const field =
      modalState.kind === "entry"
        ? "entrySignals"
        : modalState.kind === "trend"
          ? "trendFilters"
          : "exitSignals";
    const list = config[field];
    const nextList = modalState.editing
      ? list.map((item) => (item.id === rule.id ? rule : item))
      : [...list, rule];
    update(field, nextList);
    setModalState((s) => ({ ...s, open: false, editing: null }));
  }

  function handleDeleteSignal(kind: "entry" | "trend" | "exit", id: string) {
    const field =
      kind === "entry" ? "entrySignals" : kind === "trend" ? "trendFilters" : "exitSignals";
    update(
      field,
      config[field].filter((item) => item.id !== id)
    );
  }

  function handleStrategyChange(nextStrategy: StrategyType) {
    const nextConfig: BotConfig = {
      ...config,
      strategyType: nextStrategy,
    };
    if (nextStrategy === "scalping-m1" && !nextConfig.scalpingConfig) {
      nextConfig.scalpingConfig = { ...DEFAULT_SCALPING_CONFIG };
    }
    if (nextStrategy === "trendline-micro-scalping" && !nextConfig.trendlineConfig) {
      nextConfig.trendlineConfig = { ...DEFAULT_TRENDLINE_CONFIG };
    }
    onChange(nextConfig);
  }

  const isBuiltinStrategy =
    config.strategyType === "scalping-m1" ||
    config.strategyType === "trendline-micro-scalping";
  const showGridStep = GRID_STRATEGIES.includes(config.strategyType);
  const showMultiplier = MULTIPLIER_STRATEGIES.includes(config.strategyType);

  return (
    <div className="space-y-5 max-w-[980px]">
      {/* Workspace Header & Quick Mode Switch */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
            Create New Trading Bot
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Configure your MetaTrader Expert Advisor step by step, then generate and download the
            source files.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onSwitchToIdea}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#4A0D6B] bg-white border border-[#4A0D6B]/25 hover:bg-[#4A0D6B]/[0.04] rounded-md transition-colors whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>Switch to AI Idea Mode</span>
          </button>
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* Active Edit Mode Banner */}
      {editingBotName && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-blue-50 border border-blue-200 rounded-lg px-4 py-3 text-xs sm:text-sm text-blue-900">
          <span>
            Editing saved bot: <strong className="font-semibold">{editingBotName}</strong>.
            Rebuilding will update this bot in place (or choose &ldquo;Save as New Copy&rdquo;).
          </span>
          {onCancelEditing && (
            <button
              type="button"
              onClick={onCancelEditing}
              className="self-start sm:self-auto px-3 py-1.5 text-xs font-semibold text-blue-800 bg-white border border-blue-300 hover:bg-blue-100 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              Cancel Editing
            </button>
          )}
        </div>
      )}

      {/* Step 1: Platform & Money Management */}
      <section className="bg-white border border-slate-200/90 rounded-lg p-4 sm:p-7">
        <h2 className="font-display text-lg font-medium text-[#2572B8] mb-5">
          Step 1: Platform & Money Management
        </h2>

        <div className="space-y-4 max-w-2xl">
          {/* Platform */}
          <div className="grid grid-cols-1 sm:grid-cols-[190px_1fr] items-center gap-2 sm:gap-4">
            <div className="flex items-center gap-1.5 sm:justify-end">
              <label className="text-sm font-semibold text-slate-800">Target Platform</label>
              <HelpTooltip
                title="Target Platform"
                text="Choose MetaTrader 5 (.mq5), MetaTrader 4 (.mq4), or generate both source files simultaneously from the same rules."
              />
            </div>
            <div className="flex flex-wrap items-center gap-4">
              {(
                [
                  { id: "mt5", label: "MT5 (.mq5)" },
                  { id: "mt4", label: "MT4 (.mq4)" },
                  { id: "both", label: "Both MT4 & MT5" },
                ] as Array<{ id: PlatformTarget; label: string }>
              ).map((opt) => (
                <label
                  key={opt.id}
                  className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer whitespace-nowrap"
                >
                  <input
                    type="radio"
                    name="platform"
                    checked={config.platform === opt.id}
                    onChange={() => update("platform", opt.id)}
                    className="w-4 h-4 text-[#2572B8] accent-[#2572B8]"
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Strategy Type */}
          <div className="grid grid-cols-1 sm:grid-cols-[190px_1fr] items-center gap-2 sm:gap-4">
            <div className="flex items-center gap-1.5 sm:justify-end">
              <label htmlFor="strategy-type" className="text-sm font-semibold text-slate-800">
                Strategy Type
              </label>
              <HelpTooltip
                title="Strategy Architecture"
                text="Pick Basic for clean single entries, or select Grid, Recovery Zone Hedging, or Martingale for multi-order basket management."
              />
            </div>
            <div>
              <select
                id="strategy-type"
                value={config.strategyType}
                onChange={(e) => handleStrategyChange(e.target.value as StrategyType)}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2572B8]/30 focus:border-[#2572B8]"
              >
                {STRATEGY_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-xs text-slate-500">
                {STRATEGY_OPTIONS.find((s) => s.id === config.strategyType)?.summary}
              </p>
            </div>
          </div>

          {isBuiltinStrategy && (
            <StrategySettingsPanel config={config} onChange={onChange} />
          )}

          {/* Lot Sizing */}
          <div className="grid grid-cols-1 sm:grid-cols-[190px_1fr] items-center gap-2 sm:gap-4">
            <div className="flex items-center gap-1.5 sm:justify-end">
              <label htmlFor="lot-mode" className="text-sm font-semibold text-slate-800">
                Lot Sizing
              </label>
              <HelpTooltip
                title="Position Sizing"
                text="Risk % dynamically calculates lot size from account balance and Stop Loss distance. Fixed Lot always uses the exact lot value entered."
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_140px] gap-2.5">
              <select
                id="lot-mode"
                value={config.lotMode}
                onChange={(e) => update("lotMode", e.target.value as LotMode)}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2572B8]/30 focus:border-[#2572B8]"
              >
                <option value="risk-percent">Risk % of Account Balance</option>
                <option value="fixed">Fixed Lot Size</option>
                <option value="balance-ratio">0.01 Lot per $1,000 Balance</option>
              </select>
              <div className="relative">
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={config.lotValue}
                  onChange={(e) => update("lotValue", Number(e.target.value) || 0.01)}
                  aria-label="Lot or risk value"
                  className="w-full h-10 px-3 pr-11 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2572B8]/30 focus:border-[#2572B8]"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-500 pointer-events-none">
                  {config.lotMode === "risk-percent" ? "%" : "lot"}
                </span>
              </div>
            </div>
          </div>

          {/* Max Open Orders & Spread & Magic */}
          <div className="grid grid-cols-1 sm:grid-cols-[190px_1fr] items-center gap-2 sm:gap-4">
            <div className="flex items-center gap-1.5 sm:justify-end">
              <label htmlFor="max-orders" className="text-sm font-semibold text-slate-800">
                Execution Limits
              </label>
              <HelpTooltip
                title="Execution Limits"
                text="Max Orders limits simultaneous trades. Max Spread prevents entries during news spikes. Magic Number isolates this bot's orders from other EAs."
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <span className="block text-[11px] font-medium text-slate-500 mb-1">
                  Max Orders
                </span>
                <input
                  id="max-orders"
                  type="number"
                  min="1"
                  max="50"
                  value={config.maxOrders}
                  onChange={(e) => update("maxOrders", Math.max(1, Number(e.target.value) || 1))}
                  className="w-full h-9 px-2.5 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2572B8]/30"
                />
              </div>
              <div>
                <span className="block text-[11px] font-medium text-slate-500 mb-1">
                  Max Spread (pts)
                </span>
                <input
                  type="number"
                  min="0"
                  max="500"
                  value={config.maxSpreadPoints}
                  onChange={(e) =>
                    update("maxSpreadPoints", Math.max(0, Number(e.target.value) || 0))
                  }
                  className="w-full h-9 px-2.5 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2572B8]/30"
                />
              </div>
              <div>
                <span className="block text-[11px] font-medium text-slate-500 mb-1">
                  Magic Number
                </span>
                <input
                  type="number"
                  min="1"
                  value={config.magicNumber}
                  onChange={(e) => update("magicNumber", Math.max(1, Number(e.target.value) || 1))}
                  className="w-full h-9 px-2.5 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2572B8]/30"
                />
              </div>
            </div>
          </div>

          {(showGridStep || showMultiplier) && (
            <div className="grid grid-cols-1 sm:grid-cols-[190px_1fr] items-center gap-2 sm:gap-4 pt-1">
              <div className="flex items-center gap-1.5 sm:justify-end">
                <label className="text-sm font-semibold text-slate-800">Grid / Sizing</label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {showGridStep && (
                  <div>
                    <span className="block text-[11px] font-medium text-slate-500 mb-1">
                      Grid / Zone Step (pips)
                    </span>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      value={config.gridStepPips}
                      onChange={(e) => update("gridStepPips", Math.max(1, Number(e.target.value) || 20))}
                      className="w-full h-9 px-2.5 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2572B8]/30"
                    />
                  </div>
                )}
                {showMultiplier && (
                  <div>
                    <span className="block text-[11px] font-medium text-slate-500 mb-1">
                      Lot Multiplier
                    </span>
                    <input
                      type="number"
                      min="1"
                      max="3"
                      step="0.05"
                      value={config.lotMultiplier}
                      onChange={(e) =>
                        update("lotMultiplier", Math.max(1, Number(e.target.value) || 1.5))
                      }
                      className="w-full h-9 px-2.5 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2572B8]/30"
                    />
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Step 2: Trade Management (Mirrors Screenshot 22) */}
      <section className="bg-white border border-slate-200/90 rounded-lg p-4 sm:p-7">
        <h2 className="font-display text-lg font-medium text-[#2572B8] mb-5">
          Step 2: Trade Management
        </h2>

        <div className="space-y-4 max-w-2xl">
          {/* Stop Loss */}
          <div className="grid grid-cols-1 sm:grid-cols-[190px_1fr] items-center gap-2 sm:gap-4">
            <div className="flex items-center gap-1.5 sm:justify-end">
              <label htmlFor="sl-type" className="text-sm font-semibold text-slate-800">
                Stop Loss
              </label>
              <HelpTooltip
                title="Stop Loss Mode"
                text="ATR Stop Loss adapts automatically to market volatility (e.g., 1.5 × ATR(14)). Fixed Pips places a constant stop distance. Swing/Candle High/Low places stops behind structure."
              />
            </div>
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
              <select
                id="sl-type"
                value={config.stopLossType}
                onChange={(e) => {
                  const val = e.target.value as StopLossType;
                  update("stopLossType", val);
                  if (val === "atr") {
                    onChange({
                      ...config,
                      stopLossType: val,
                      stopLossParam: "Coef x ATR",
                      stopLossValue: config.stopLossValue > 10 ? 1.5 : config.stopLossValue,
                    });
                  } else if (val === "fixed-pips") {
                    onChange({
                      ...config,
                      stopLossType: val,
                      stopLossParam: "Pips",
                      stopLossValue: config.stopLossValue < 5 ? 25 : config.stopLossValue,
                    });
                  }
                }}
                className="w-full sm:flex-1 sm:min-w-[200px] h-10 px-3 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2572B8]/30 focus:border-[#2572B8]"
              >
                <option value="atr">Calculated From ATR Indicator</option>
                <option value="fixed-pips">Fixed Distance (Pips)</option>
                <option value="candle-hl">Previous Candle High / Low</option>
                <option value="swing-hl">Recent Swing High / Low</option>
                <option value="none">None (No Stop Loss)</option>
              </select>

              {config.stopLossType !== "none" && (
                <>
                  <input
                    type="number"
                    step={config.stopLossType === "atr" ? "0.1" : "1"}
                    min="0.1"
                    value={config.stopLossValue}
                    onChange={(e) => update("stopLossValue", Number(e.target.value) || 1)}
                    aria-label="Stop Loss value"
                    className="w-24 h-10 px-2.5 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2572B8]/30"
                  />
                  <span className="text-xs text-slate-500 whitespace-nowrap sm:w-20 shrink-0">
                    {config.stopLossType === "atr"
                      ? "× ATR"
                      : config.stopLossType === "fixed-pips"
                        ? "pips"
                        : "bars"}
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Take Profit */}
          <div className="grid grid-cols-1 sm:grid-cols-[190px_1fr] items-center gap-2 sm:gap-4">
            <div className="flex items-center gap-1.5 sm:justify-end">
              <label htmlFor="tp-type" className="text-sm font-semibold text-slate-800">
                Take Profit
              </label>
              <HelpTooltip
                title="Take Profit Mode"
                text="Risk/Reward Ratio automatically sets your Take Profit as a multiple of your calculated Stop Loss distance (for example, 2.0 × SL for a 1:2 R:R)."
              />
            </div>
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
              <select
                id="tp-type"
                value={config.takeProfitType}
                onChange={(e) => {
                  const val = e.target.value as TakeProfitType;
                  if (val === "rr-ratio" || val === "atr") {
                    onChange({
                      ...config,
                      takeProfitType: val,
                      takeProfitParam: val === "rr-ratio" ? "Coef x SL" : "Coef x ATR",
                      takeProfitValue: config.takeProfitValue > 10 ? 2.0 : config.takeProfitValue,
                    });
                  } else if (val === "fixed-pips") {
                    onChange({
                      ...config,
                      takeProfitType: val,
                      takeProfitParam: "Pips",
                      takeProfitValue: config.takeProfitValue < 5 ? 50 : config.takeProfitValue,
                    });
                  } else {
                    update("takeProfitType", val);
                  }
                }}
                className="w-full sm:flex-1 sm:min-w-[200px] h-10 px-3 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2572B8]/30 focus:border-[#2572B8]"
              >
                <option value="rr-ratio">Risk/Reward Ratio (SL × Coef.)</option>
                <option value="fixed-pips">Fixed Distance (Pips)</option>
                <option value="atr">Calculated From ATR Indicator</option>
                <option value="opposite-signal">Close on Opposite Signal Only</option>
                <option value="none">None (Manual / Exit Rule)</option>
              </select>

              {config.takeProfitType !== "none" && config.takeProfitType !== "opposite-signal" && (
                <>
                  <input
                    type="number"
                    step={config.takeProfitType === "fixed-pips" ? "1" : "0.1"}
                    min="0.1"
                    value={config.takeProfitValue}
                    onChange={(e) => update("takeProfitValue", Number(e.target.value) || 2)}
                    aria-label="Take Profit value"
                    className="w-24 h-10 px-2.5 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2572B8]/30"
                  />
                  <span className="text-xs text-slate-500 whitespace-nowrap sm:w-20 shrink-0">
                    {config.takeProfitType === "rr-ratio"
                      ? "× SL"
                      : config.takeProfitType === "atr"
                        ? "× ATR"
                        : "pips"}
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Trailing Stop */}
          <div className="grid grid-cols-1 sm:grid-cols-[190px_1fr] items-center gap-2 sm:gap-4">
            <div className="flex items-center gap-1.5 sm:justify-end">
              <label htmlFor="trailing-type" className="text-sm font-semibold text-slate-800">
                Trailing Stop
              </label>
              <HelpTooltip
                title="Trailing Stop & Break-Even"
                text="Move your Stop Loss automatically to protect open profit. Break-Even shifts SL to entry once price travels your specified distance in profit."
              />
            </div>
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
              <select
                id="trailing-type"
                value={config.trailingType}
                onChange={(e) => update("trailingType", e.target.value as TrailingType)}
                className="w-full sm:flex-1 sm:min-w-[200px] h-10 px-3 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2572B8]/30 focus:border-[#2572B8]"
              >
                <option value="none">None (Disabled)</option>
                <option value="fixed-pips">Fixed Trailing Stop (Pips)</option>
                <option value="step-trailing">Step Trailing Stop</option>
                <option value="atr">ATR Trailing Stop</option>
                <option value="break-even">Break-Even Only</option>
              </select>

              {config.trailingType !== "none" && (
                <>
                  <input
                    type="number"
                    step={config.trailingType === "atr" ? "0.1" : "1"}
                    min="0.5"
                    value={config.trailingValue}
                    onChange={(e) => update("trailingValue", Number(e.target.value) || 20)}
                    aria-label="Trailing Stop value"
                    className="w-24 h-10 px-2.5 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2572B8]/30"
                  />
                  <span className="text-xs text-slate-500 whitespace-nowrap sm:w-20 shrink-0">
                    {config.trailingType === "atr" ? "× ATR" : "pips"}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Dedicated Basket Profit Management Section */}
        <fieldset className="mt-7 border border-slate-300/90 rounded-md px-3 sm:px-6 pb-5 sm:pb-6 pt-3 max-w-2xl min-w-0 bg-slate-50/40">
          <legend className="px-2 text-sm font-semibold text-[#2572B8]">
            Basket Profit Management
          </legend>

          <div className="space-y-4">
            {/* 1. Enable Basket Profit Management (ON/OFF Toggle) */}
            <div className="flex items-center justify-between gap-4 pt-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <label
                  htmlFor="basket-profit-enabled"
                  className="text-sm font-semibold text-slate-800 cursor-pointer"
                >
                  Enable Basket Profit Management
                </label>
                <HelpTooltip
                  title="Basket Profit Management"
                  text="Monitors combined floating profit (including swaps and commissions where available) across all positions belonging to this EA and symbol, while preserving each trade's individual Stop Loss."
                />
              </div>
              <button
                id="basket-profit-enabled"
                type="button"
                role="switch"
                aria-checked={Boolean(config.basketProfitEnabled)}
                onClick={() => {
                  const nextEnabled = !config.basketProfitEnabled;
                  onChange({
                    ...config,
                    basketProfitEnabled: nextEnabled,
                    basketProfitTargetType: config.basketProfitTargetType ?? "usd",
                    basketProfitTarget:
                      config.basketProfitTarget > 0
                        ? config.basketProfitTarget
                        : config.basketProfitTargetType === "percent"
                          ? 1.0
                          : 15,
                    basketCloseAll:
                      typeof config.basketCloseAll === "boolean" ? config.basketCloseAll : true,
                    basketCloseOnOppositeMomentum: Boolean(config.basketCloseOnOppositeMomentum),
                    basketCooldownSeconds:
                      typeof config.basketCooldownSeconds === "number" &&
                      Number.isFinite(config.basketCooldownSeconds)
                        ? Math.max(0, Math.round(config.basketCooldownSeconds))
                        : 60,
                  });
                }}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2572B8]/50 ${
                  config.basketProfitEnabled ? "bg-[#1A8A3E]" : "bg-slate-300"
                }`}
              >
                <span className="sr-only">Enable Basket Profit Management</span>
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                    config.basketProfitEnabled ? "translate-x-6" : "translate-x-1"
                  }`}
                />
              </button>
            </div>

            {config.basketProfitEnabled && (
              <div className="space-y-4 pt-2 border-t border-slate-200/80">
                {/* 2. Profit Target Type */}
                <div className="grid grid-cols-1 sm:grid-cols-[200px_1fr] items-center gap-2 sm:gap-4">
                  <div className="flex items-center gap-1.5 sm:justify-end">
                    <label
                      htmlFor="basket-target-type"
                      className="text-sm font-semibold text-slate-800"
                    >
                      Profit Target Type
                    </label>
                    <HelpTooltip
                      title="Profit Target Type"
                      text="Choose Fixed USD ($) for an exact profit amount in account currency, or Percentage (%) of your current account balance."
                    />
                  </div>
                  <select
                    id="basket-target-type"
                    value={config.basketProfitTargetType === "percent" ? "percent" : "usd"}
                    onChange={(e) => {
                      const nextType = e.target.value === "percent" ? "percent" : "usd";
                      const curVal = Number(config.basketProfitTarget) || 0;
                      const nextTarget =
                        nextType === "percent"
                          ? curVal > 20 || curVal <= 0
                            ? 1.0
                            : curVal
                          : curVal > 0 && curVal < 1
                            ? 15
                            : curVal || 15;
                      onChange({
                        ...config,
                        basketProfitTargetType: nextType,
                        basketProfitTarget: nextTarget,
                      });
                    }}
                    className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2572B8]/30 focus:border-[#2572B8]"
                  >
                    <option value="usd">Fixed USD ($)</option>
                    <option value="percent">Percentage (%)</option>
                  </select>
                </div>

                {/* 3. Basket Profit Target */}
                <div className="grid grid-cols-1 sm:grid-cols-[200px_1fr] items-center gap-2 sm:gap-4">
                  <div className="flex items-center gap-1.5 sm:justify-end">
                    <label
                      htmlFor="basket-profit-target"
                      className="text-sm font-semibold text-slate-800"
                    >
                      Basket Profit Target
                    </label>
                    <HelpTooltip
                      title="Basket Profit Target"
                      text="Combined floating net profit (including swaps and commissions where available) required to trigger basket closure."
                    />
                  </div>
                  <div className="flex items-center gap-2.5">
                    <input
                      id="basket-profit-target"
                      type="number"
                      step={config.basketProfitTargetType === "percent" ? "0.1" : "0.5"}
                      min="0.05"
                      max={config.basketProfitTargetType === "percent" ? "100" : undefined}
                      value={config.basketProfitTarget ?? 15}
                      onChange={(e) => {
                        const raw = Number(e.target.value);
                        const isPct = config.basketProfitTargetType === "percent";
                        const clamped = Number.isFinite(raw)
                          ? Math.min(isPct ? 100 : 1000000, Math.max(0.05, raw))
                          : isPct
                            ? 1.0
                            : 15;
                        update("basketProfitTarget", clamped);
                      }}
                      aria-label="Basket Profit Target"
                      className="w-32 h-10 px-2.5 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2572B8]/30"
                    />
                    <span className="text-xs font-medium text-slate-600 whitespace-nowrap">
                      {config.basketProfitTargetType === "percent"
                        ? "% of account balance"
                        : "USD (account currency)"}
                    </span>
                  </div>
                </div>

                {/* 4. Close All Basket Positions (ON/OFF Toggle) */}
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <label
                      htmlFor="basket-close-all"
                      className="text-sm font-semibold text-slate-800 cursor-pointer"
                    >
                      Close All Basket Positions
                    </label>
                    <HelpTooltip
                      title="Close All Basket Positions"
                      text="When ON, closes every open EA position on this symbol together once the basket target is hit. When OFF on hedging accounts, closes only the highest-profit position and keeps individual Stop Loss on remaining trades. Netting accounts always close the combined symbol position."
                    />
                  </div>
                  <button
                    id="basket-close-all"
                    type="button"
                    role="switch"
                    aria-checked={config.basketCloseAll !== false}
                    onClick={() => update("basketCloseAll", config.basketCloseAll === false)}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2572B8]/50 ${
                      config.basketCloseAll !== false ? "bg-[#1A8A3E]" : "bg-slate-300"
                    }`}
                  >
                    <span className="sr-only">Close All Basket Positions</span>
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                        config.basketCloseAll !== false ? "translate-x-6" : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>

                {/* 5. Close Basket on Opposite Momentum (ON/OFF Toggle) */}
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <label
                      htmlFor="basket-close-opposite"
                      className="text-sm font-semibold text-slate-800 cursor-pointer"
                    >
                      Close Basket on Opposite Momentum
                    </label>
                    <HelpTooltip
                      title="Opposite Momentum Exit"
                      text="Closes the active basket early if a completed candle confirms strong momentum or reversal against the open basket direction."
                    />
                  </div>
                  <button
                    id="basket-close-opposite"
                    type="button"
                    role="switch"
                    aria-checked={Boolean(config.basketCloseOnOppositeMomentum)}
                    onClick={() =>
                      update(
                        "basketCloseOnOppositeMomentum",
                        !config.basketCloseOnOppositeMomentum
                      )
                    }
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2572B8]/50 ${
                      config.basketCloseOnOppositeMomentum ? "bg-[#1A8A3E]" : "bg-slate-300"
                    }`}
                  >
                    <span className="sr-only">Close Basket on Opposite Momentum</span>
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                        config.basketCloseOnOppositeMomentum ? "translate-x-6" : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>

                {/* 6. Cooldown After Basket Closure */}
                <div className="grid grid-cols-1 sm:grid-cols-[200px_1fr] items-center gap-2 sm:gap-4">
                  <div className="flex items-center gap-1.5 sm:justify-end">
                    <label
                      htmlFor="basket-cooldown-seconds"
                      className="text-sm font-semibold text-slate-800"
                    >
                      Cooldown After Basket Closure
                    </label>
                    <HelpTooltip
                      title="Post-Closure Cooldown"
                      text="Blocks new trade entries for this many seconds after a basket finishes closing (0 = no cooldown). Also locks out duplicate entries while basket closure is still in progress."
                    />
                  </div>
                  <div className="flex items-center gap-2.5">
                    <input
                      id="basket-cooldown-seconds"
                      type="number"
                      step="1"
                      min="0"
                      max="86400"
                      value={config.basketCooldownSeconds ?? 60}
                      onChange={(e) => {
                        const raw = Number(e.target.value);
                        const clamped = Number.isFinite(raw)
                          ? Math.min(86400, Math.max(0, Math.round(raw)))
                          : 0;
                        update("basketCooldownSeconds", clamped);
                      }}
                      aria-label="Cooldown after basket closure in seconds"
                      className="w-32 h-10 px-2.5 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2572B8]/30"
                    />
                    <span className="text-xs font-medium text-slate-600 whitespace-nowrap">
                      seconds
                    </span>
                  </div>
                </div>

                <p className="text-xs text-slate-500 pt-1">
                  Compatible with both hedging and netting accounts. Individual Stop Loss
                  protection stays active, and new entries are locked during basket closure.
                </p>
              </div>
            )}
          </div>
        </fieldset>
      </section>

      {/* Step 3: Entry & Exit Rules (Mirrors Screenshot 23) */}
      <section className="bg-white border border-slate-200/90 rounded-lg p-4 sm:p-7 space-y-6">
        <h2 className="font-display text-lg font-medium text-[#2572B8]">
          Step 3: Entry & Exit Rules
        </h2>

        {/* Entry Rules Panel */}
        <fieldset className="border border-slate-300/90 rounded-md px-3 sm:px-6 pb-5 sm:pb-6 pt-3 space-y-6 min-w-0">
          <legend className="px-2 text-sm font-semibold text-amber-700">Entry Rules</legend>

          {/* Entry Signals */}
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-[#1A8A3E] underline underline-offset-4">
                Entry Signals
              </h3>
              <HelpTooltip
                title="Entry Signals"
                text="When you add multiple Entry Signals, all rules must agree simultaneously (AND logic) before the bot opens a Buy or Sell trade."
              />
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5">
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-semibold text-slate-800">Authorized Order Types</span>
                <HelpTooltip
                  title="Authorized Order Types"
                  text="Restrict the bot to Buy-only, Sell-only, or allow both directions."
                />
              </div>
              <div className="flex flex-wrap items-center gap-4 sm:gap-5">
                {(
                  [
                    { id: "all", label: "All" },
                    { id: "buy", label: "Buy" },
                    { id: "sell", label: "Sell" },
                  ] as Array<{ id: AuthorizedOrders; label: string }>
                ).map((opt) => (
                  <label
                    key={opt.id}
                    className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer"
                  >
                    <input
                      type="radio"
                      name="authorizedOrders"
                      checked={config.authorizedOrders === opt.id}
                      onChange={() => update("authorizedOrders", opt.id)}
                      className="w-4 h-4 accent-[#2572B8]"
                    />
                    <span>{opt.label}</span>
                  </label>
                ))}
              </div>
            </div>

            <SignalTable
              rows={config.entrySignals}
              ruleColumnLabel="Buy & Sell Rule"
              emptyText="No entry signals yet. Click Add Entry Signal below to pick indicators like Moving Average, RSI, MACD, or Bollinger Bands."
              onEdit={(r) => openEditModal("entry", r)}
              onDelete={(id) => handleDeleteSignal("entry", id)}
            />

            <button
              type="button"
              onClick={() => openAddModal("entry")}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#2B79C2] hover:bg-[#1E5F9B] rounded-md transition-colors whitespace-nowrap"
            >
              <PlusCircle className="w-3.5 h-3.5 shrink-0" />
              <span>Add Entry Signal</span>
            </button>
          </div>

          <hr className="border-slate-200" />

          {/* Trend Filter */}
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-[#1A8A3E] underline underline-offset-4">
                Trend Filter (Optional)
              </h3>
              <HelpTooltip
                title="Trend Filter"
                text="Higher-timeframe directional gate (e.g., H4 EMA 200). Only Buy when the filter is bullish and only Sell when bearish."
              />
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5">
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-semibold text-slate-800">
                  Close Orders on Trend Change
                </span>
                <HelpTooltip
                  title="Close on Trend Change"
                  text="If Yes, open Buy trades close automatically if the Trend Filter flips bearish (and vice versa)."
                />
              </div>
              <div className="flex flex-wrap items-center gap-4 sm:gap-5">
                <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                  <input
                    type="radio"
                    name="closeOnTrendChange"
                    checked={config.closeOnTrendChange}
                    onChange={() => update("closeOnTrendChange", true)}
                    className="w-4 h-4 accent-[#2572B8]"
                  />
                  <span>Yes</span>
                </label>
                <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                  <input
                    type="radio"
                    name="closeOnTrendChange"
                    checked={!config.closeOnTrendChange}
                    onChange={() => update("closeOnTrendChange", false)}
                    className="w-4 h-4 accent-[#2572B8]"
                  />
                  <span>No</span>
                </label>
              </div>
            </div>

            <SignalTable
              rows={config.trendFilters}
              ruleColumnLabel="Filter Rule"
              emptyText="Optional. Add a filter such as H1 Moving Average or H4 ADX to stay aligned with the broader trend."
              onEdit={(r) => openEditModal("trend", r)}
              onDelete={(id) => handleDeleteSignal("trend", id)}
            />

            <button
              type="button"
              onClick={() => openAddModal("trend")}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#2B79C2] hover:bg-[#1E5F9B] rounded-md transition-colors whitespace-nowrap"
            >
              <PlusCircle className="w-3.5 h-3.5 shrink-0" />
              <span>Add Trend Filter</span>
            </button>
          </div>
        </fieldset>

        {/* Exit Rules Panel */}
        <fieldset className="border border-slate-300/90 rounded-md px-3 sm:px-6 pb-5 sm:pb-6 pt-3 space-y-4 min-w-0">
          <legend className="px-2 text-sm font-semibold text-amber-700">
            Exit Rules (Optional)
          </legend>

          <div className="flex items-center gap-2">
            <h3 className="text-sm font-bold text-[#DC2626] underline underline-offset-4">
              Exit Signals
            </h3>
            <HelpTooltip
              title="Exit Signals"
              text="Close open trades early whenever an exit indicator condition triggers, even before Take Profit or Stop Loss is hit."
            />
          </div>

          <SignalTable
            rows={config.exitSignals}
            ruleColumnLabel="Exit Rule"
            emptyText="Optional. Leave empty to rely strictly on Stop Loss, Take Profit, and Trailing Stop."
            onEdit={(r) => openEditModal("exit", r)}
            onDelete={(id) => handleDeleteSignal("exit", id)}
          />

          <button
            type="button"
            onClick={() => openAddModal("exit")}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#2B79C2] hover:bg-[#1E5F9B] rounded-md transition-colors whitespace-nowrap"
          >
            <PlusCircle className="w-3.5 h-3.5 shrink-0" />
            <span>Add Exit Signal</span>
          </button>
        </fieldset>

        {/* Extra Custom Idea Notes */}
        <div className="pt-1">
          <label
            htmlFor="custom-idea-notes"
            className="block text-sm font-semibold text-slate-800 mb-1.5"
          >
            Extra Custom Idea Notes (Optional)
          </label>
          <textarea
            id="custom-idea-notes"
            rows={2}
            value={config.customIdeaNotes}
            onChange={(e) => update("customIdeaNotes", e.target.value)}
            placeholder="Add any extra logic in plain English (e.g., avoid entries on Friday after 16:00, skip candles larger than 2.5x ATR, or move SL to break-even at 1R)."
            className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2572B8]/30 focus:border-[#2572B8]"
          />
        </div>
      </section>

      {/* Step 4: Other Settings (Mirrors Screenshot 24) */}
      <section className="bg-white border border-slate-200/90 rounded-lg p-4 sm:p-7">
        <h2 className="font-display text-lg font-medium text-[#2572B8] mb-5">
          Step 4: Other Settings
        </h2>

        <div className="space-y-4 max-w-2xl">
          {/* Trading Mode */}
          <div className="grid grid-cols-1 sm:grid-cols-[190px_1fr] items-center gap-2 sm:gap-4">
            <div className="flex items-center gap-1.5 sm:justify-end">
              <span className="text-sm font-semibold text-slate-800">Trading Mode</span>
              <HelpTooltip
                title="Trading Mode"
                text="AUTOMATIC executes Buy/Sell orders directly in MetaTrader. MANUAL triggers alerts only so you can decide whether to place each trade."
              />
            </div>
            <div className="flex flex-wrap items-center gap-4 sm:gap-6">
              <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                <input
                  type="radio"
                  name="tradingMode"
                  checked={config.tradingMode === "automatic"}
                  onChange={() => update("tradingMode", "automatic")}
                  className="w-4 h-4 accent-[#2572B8]"
                />
                <span>Automatic</span>
              </label>
              <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                <input
                  type="radio"
                  name="tradingMode"
                  checked={config.tradingMode === "manual"}
                  onChange={() => update("tradingMode", "manual")}
                  className="w-4 h-4 accent-[#2572B8]"
                />
                <span>Manual (Signals Only)</span>
              </label>
            </div>
          </div>

          {/* Alerts */}
          <div className="flex items-center justify-between sm:grid sm:grid-cols-[190px_1fr] sm:items-center gap-2 sm:gap-4">
            <label htmlFor="mobile-alert" className="text-sm font-semibold text-slate-800 sm:text-right">
              Mobile Alert
            </label>
            <input
              id="mobile-alert"
              type="checkbox"
              checked={config.mobileAlert}
              onChange={(e) => update("mobileAlert", e.target.checked)}
              className="w-4 h-4 accent-[#2572B8] rounded"
            />
          </div>

          <div className="flex items-center justify-between sm:grid sm:grid-cols-[190px_1fr] sm:items-center gap-2 sm:gap-4">
            <label htmlFor="email-alert" className="text-sm font-semibold text-slate-800 sm:text-right">
              Email Alert
            </label>
            <input
              id="email-alert"
              type="checkbox"
              checked={config.emailAlert}
              onChange={(e) => update("emailAlert", e.target.checked)}
              className="w-4 h-4 accent-[#2572B8] rounded"
            />
          </div>

          <div className="flex items-center justify-between sm:grid sm:grid-cols-[190px_1fr] sm:items-center gap-2 sm:gap-4">
            <label htmlFor="sound-alert" className="text-sm font-semibold text-slate-800 sm:text-right">
              Sound Alert
            </label>
            <input
              id="sound-alert"
              type="checkbox"
              checked={config.soundAlert}
              onChange={(e) => update("soundAlert", e.target.checked)}
              className="w-4 h-4 accent-[#2572B8] rounded"
            />
          </div>

          {/* Trading Hours */}
          <div className="grid grid-cols-1 sm:grid-cols-[190px_1fr] items-center gap-2 sm:gap-4">
            <div className="flex items-center gap-1.5 sm:justify-end">
              <label htmlFor="start-hour" className="text-sm font-semibold text-slate-800">
                Trading Hours
              </label>
              <HelpTooltip
                title="Session Filter (Server Time)"
                text="Restrict new order entries to specific MetaTrader server hours (24h format, e.g., 07:00 to 20:00). Leave empty to trade 24 hours."
              />
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <input
                id="start-hour"
                type="text"
                placeholder="07:00"
                value={config.startHour}
                onChange={(e) => update("startHour", e.target.value)}
                className="flex-1 min-w-[90px] sm:flex-none sm:w-28 h-10 px-3 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2572B8]/30"
              />
              <span className="text-xs font-bold text-slate-700 shrink-0">TO</span>
              <input
                type="text"
                placeholder="20:00"
                aria-label="Trading end hour"
                value={config.endHour}
                onChange={(e) => update("endHour", e.target.value)}
                className="flex-1 min-w-[90px] sm:flex-none sm:w-28 h-10 px-3 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2572B8]/30"
              />
              <span className="text-xs text-slate-500 w-full sm:w-auto">Optional (blank = 24h)</span>
            </div>
          </div>

          {/* Trading Days */}
          <div className="grid grid-cols-1 sm:grid-cols-[190px_1fr] items-center gap-2 sm:gap-4">
            <div className="flex items-center gap-1.5 sm:justify-end">
              <label htmlFor="start-day" className="text-sm font-semibold text-slate-800">
                Trading Days
              </label>
              <HelpTooltip
                title="Trading Days Filter"
                text="Restrict new entries to a weekly day range (e.g., Monday to Friday). Leave blank to allow every trading day."
              />
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                id="start-day"
                value={config.startDay}
                onChange={(e) => update("startDay", e.target.value)}
                className="flex-1 min-w-[100px] sm:flex-none sm:w-32 h-10 px-2.5 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2572B8]/30"
              >
                {DAYS_OF_WEEK.map((d) => (
                  <option key={`start-${d || "any"}`} value={d}>
                    {d || "Any day"}
                  </option>
                ))}
              </select>
              <span className="text-xs font-bold text-slate-700 shrink-0">TO</span>
              <select
                aria-label="Trading end day"
                value={config.endDay}
                onChange={(e) => update("endDay", e.target.value)}
                className="flex-1 min-w-[100px] sm:flex-none sm:w-32 h-10 px-2.5 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2572B8]/30"
              >
                {DAYS_OF_WEEK.map((d) => (
                  <option key={`end-${d || "any"}`} value={d}>
                    {d || "Any day"}
                  </option>
                ))}
              </select>
              <span className="text-xs text-slate-500 w-full sm:w-auto">Optional</span>
            </div>
          </div>
        </div>
      </section>

      {/* Bot Name Card (Mirrors Screenshot 24) */}
      <section className="bg-white border border-slate-200/90 rounded-lg p-4 sm:p-7">
        <div className="grid grid-cols-1 sm:grid-cols-[190px_1fr] items-center gap-3 sm:gap-4 max-w-2xl">
          <label htmlFor="bot-name" className="text-sm font-semibold text-slate-800 sm:text-right">
            Bot Name:
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_150px] gap-2.5">
            <input
              id="bot-name"
              type="text"
              value={config.botName}
              onChange={(e) => update("botName", e.target.value)}
              placeholder="e.g., Gold_EMA_RSI_Scalper"
              className="w-full h-10 px-3.5 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2572B8]/30 focus:border-[#2572B8]"
            />
            <input
              type="text"
              value={config.symbolHint}
              onChange={(e) => update("symbolHint", e.target.value)}
              placeholder="Symbol (EURUSD)"
              aria-label="Target symbol hint"
              className="w-full h-10 px-3 text-sm font-mono bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2572B8]/30"
            />
          </div>
        </div>
      </section>

      {/* Error Display */}
      {error && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 text-red-800 rounded-lg px-4 py-3 text-sm"
        >
          <strong className="font-semibold">Generation Error: </strong>
          {error}
        </div>
      )}

      {/* Primary Action Button */}
      <div className="flex flex-col items-center gap-2.5 pt-2 pb-6">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5 w-full sm:w-auto">
          <button
            type="button"
            onClick={onGenerate}
            disabled={isGenerating}
            className="inline-flex items-center justify-center gap-2.5 w-full sm:w-auto sm:min-w-[230px] px-8 py-3.5 text-base font-semibold text-white bg-[#45A852] hover:bg-[#388E43] disabled:opacity-70 disabled:cursor-not-allowed rounded-md shadow-sm transition-colors whitespace-nowrap"
          >
            {isGenerating ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin shrink-0" />
                <span className="truncate max-w-[260px] sm:max-w-none">
                  {statusText || "Building Your Bot..."}
                </span>
              </>
            ) : (
              <>
                <Settings className="w-5 h-5 shrink-0" />
                <span>{editingBotName ? "Save Changes & Rebuild" : "Build the Bot"}</span>
              </>
            )}
          </button>

          {editingBotName && onSaveAsNew && (
            <button
              type="button"
              onClick={onSaveAsNew}
              disabled={isGenerating}
              className="inline-flex items-center justify-center gap-2 px-5 py-3.5 text-sm font-semibold text-[#4A0D6B] bg-white border border-[#4A0D6B]/30 hover:bg-[#4A0D6B]/[0.04] disabled:opacity-60 rounded-md transition-colors whitespace-nowrap"
            >
              <span>Save as New Copy</span>
            </button>
          )}
        </div>
        {!isBuiltinStrategy &&
          config.entrySignals.length === 0 &&
          !config.customIdeaNotes.trim() && (
            <p className="text-xs text-slate-500">
              Tip: Add at least one Entry Signal or write a custom idea note before building.
            </p>
          )}
        {isBuiltinStrategy && (
          <p className="text-xs text-slate-500">
            Using built-in completed-candle trading logic for{" "}
            {STRATEGY_OPTIONS.find((s) => s.id === config.strategyType)?.label}. Step 3 Entry
            Signals are optional.
          </p>
        )}
      </div>

      {modalState.open && (
        <SignalModal
          kind={modalState.kind}
          initial={modalState.editing}
          onClose={() => setModalState((s) => ({ ...s, open: false, editing: null }))}
          onSave={handleSaveSignal}
        />
      )}
    </div>
  );
}

interface SignalTableProps {
  rows: SignalRule[];
  ruleColumnLabel: string;
  emptyText: string;
  onEdit: (rule: SignalRule) => void;
  onDelete: (id: string) => void;
}

function SignalTable({ rows, ruleColumnLabel, emptyText, onEdit, onDelete }: SignalTableProps) {
  return (
    <div className="border border-slate-200 rounded-md overflow-hidden">
      {/* Mobile Card List — every detail and action visible with no horizontal scrolling */}
      <div className="md:hidden divide-y divide-slate-200">
        {rows.length === 0 ? (
          <p className="py-4 px-3.5 text-center text-xs text-slate-500 leading-relaxed">
            {emptyText}
          </p>
        ) : (
          rows.map((row, idx) => (
            <div key={row.id} className="p-3.5 space-y-2 bg-white">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-mono tabular-nums text-slate-400">
                      #{idx + 1}
                    </span>
                    <span className="text-xs font-semibold text-slate-900">
                      {row.indicatorName}
                    </span>
                    <span className="text-[11px] font-mono text-[#2572B8] bg-blue-50 px-1.5 py-0.5 rounded">
                      {row.timeframe}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onEdit(row)}
                    aria-label={`Edit ${row.indicatorName}`}
                    className="p-1.5 text-slate-500 hover:text-[#2572B8] bg-slate-50 hover:bg-blue-50 rounded transition-colors"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(row.id)}
                    aria-label={`Delete ${row.indicatorName}`}
                    className="p-1.5 text-slate-500 hover:text-red-600 bg-slate-50 hover:bg-red-50 rounded transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div className="text-xs text-slate-700 leading-relaxed">
                <span className="font-semibold text-slate-500">{ruleColumnLabel}: </span>
                {row.rule}
              </div>
              <div className="text-[11px] font-mono text-slate-600 bg-slate-50 border border-slate-100 rounded px-2.5 py-1.5 break-words">
                {row.parameters}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Desktop Table View */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-700 tracking-wide">
              <th className="py-2.5 px-3 w-10 text-center border-r border-slate-200">#</th>
              <th className="py-2.5 px-3 w-48 border-r border-slate-200">Indicator</th>
              <th className="py-2.5 px-3 w-28 border-r border-slate-200">Time Frame</th>
              <th className="py-2.5 px-3 border-r border-slate-200">{ruleColumnLabel}</th>
              <th className="py-2.5 px-3 border-r border-slate-200">Input Parameters</th>
              <th className="py-2.5 px-3 w-20 text-center">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-xs text-slate-700">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-4 px-4 text-center text-slate-500">
                  {emptyText}
                </td>
              </tr>
            ) : (
              rows.map((row, idx) => (
                <tr key={row.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-2.5 px-3 text-center font-mono tabular-nums text-slate-500 border-r border-slate-200">
                    {idx + 1}
                  </td>
                  <td className="py-2.5 px-3 font-semibold text-slate-900 border-r border-slate-200">
                    {row.indicatorName}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-slate-700 border-r border-slate-200">
                    {row.timeframe}
                  </td>
                  <td className="py-2.5 px-3 text-slate-700 border-r border-slate-200">{row.rule}</td>
                  <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 border-r border-slate-200">
                    {row.parameters}
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="flex items-center justify-center gap-1">
                      <button
                        type="button"
                        onClick={() => onEdit(row)}
                        aria-label={`Edit ${row.indicatorName}`}
                        className="p-1.5 text-slate-500 hover:text-[#2572B8] hover:bg-blue-50 rounded transition-colors"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(row.id)}
                        aria-label={`Delete ${row.indicatorName}`}
                        className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
