import { DEFAULT_SCALPING_CONFIG, DEFAULT_TRENDLINE_CONFIG } from "../data/indicators";
import type {
  AuthorizedOrders,
  BotConfig,
  ScalpingStrategyConfig,
  TrendlineScalpingConfig,
} from "../types/bot";

interface StrategySettingsPanelProps {
  config: BotConfig;
  onChange: (next: BotConfig) => void;
}

export function StrategySettingsPanel({ config, onChange }: StrategySettingsPanelProps) {
  if (config.strategyType !== "scalping-m1" && config.strategyType !== "trendline-micro-scalping") {
    return null;
  }

  const scalping: ScalpingStrategyConfig = {
    ...DEFAULT_SCALPING_CONFIG,
    ...(config.scalpingConfig ?? {}),
  };

  const trendline: TrendlineScalpingConfig = {
    ...DEFAULT_TRENDLINE_CONFIG,
    ...(config.trendlineConfig ?? {}),
  };

  function updateScalping<K extends keyof ScalpingStrategyConfig>(
    key: K,
    value: ScalpingStrategyConfig[K]
  ) {
    onChange({
      ...config,
      scalpingConfig: {
        ...scalping,
        [key]: value,
      },
    });
  }

  function updateTrendline<K extends keyof TrendlineScalpingConfig>(
    key: K,
    value: TrendlineScalpingConfig[K]
  ) {
    onChange({
      ...config,
      trendlineConfig: {
        ...trendline,
        [key]: value,
      },
    });
  }

  const isScalping = config.strategyType === "scalping-m1";
  const directionLabel =
    config.authorizedOrders === "buy"
      ? "BUY Only"
      : config.authorizedOrders === "sell"
        ? "SELL Only"
        : "BUY & SELL";
  const sessionLabel =
    config.startHour && config.endHour ? `${config.startHour}–${config.endHour}` : "24h (All)";
  const slSummary =
    config.stopLossType === "none"
      ? "None"
      : `${config.stopLossValue} ${config.stopLossType === "atr" ? "× ATR" : config.stopLossType === "fixed-pips" ? "pips" : "bars"}`;
  const tpSummary =
    config.takeProfitType === "none"
      ? "None"
      : config.takeProfitType === "opposite-signal"
        ? "Opposite"
        : `${config.takeProfitValue} ${config.takeProfitType === "rr-ratio" ? "× SL" : config.takeProfitType === "atr" ? "× ATR" : "pips"}`;

  return (
    <div className="mt-2 border border-[#2572B8]/30 bg-[#F8FBFF] rounded-lg p-4 sm:p-5 space-y-4">
      {/* Active Strategy Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200/80">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#2572B8]">
            Active Strategy Configuration
          </p>
          <h3 className="text-sm font-bold text-slate-900">
            {isScalping ? "Scalping (M1)" : "Trendline Breakout & Retest (M1)"}
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-slate-600">
          <span className="px-2 py-0.5 bg-white border border-slate-200 rounded">
            Mode: {config.tradingMode === "manual" ? "Signals Only" : "Automatic"}
          </span>
          <span className="px-2 py-0.5 bg-white border border-slate-200 rounded">
            Orders: {directionLabel}
          </span>
        </div>
      </div>

      {/* Shared Risk & Execution Summary (synced live with Steps 1–4) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 text-xs">
        <div className="bg-white border border-slate-200 rounded-md px-2.5 py-2">
          <span className="block text-[10px] font-semibold uppercase text-slate-400">Risk / Lot</span>
          <span className="font-mono font-semibold text-slate-800">
            {config.lotValue} {config.lotMode === "risk-percent" ? "%" : "lot"}
          </span>
        </div>
        <div className="bg-white border border-slate-200 rounded-md px-2.5 py-2">
          <span className="block text-[10px] font-semibold uppercase text-slate-400">Stop Loss</span>
          <span className="font-mono font-semibold text-slate-800">{slSummary}</span>
        </div>
        <div className="bg-white border border-slate-200 rounded-md px-2.5 py-2">
          <span className="block text-[10px] font-semibold uppercase text-slate-400">Take Profit</span>
          <span className="font-mono font-semibold text-slate-800">{tpSummary}</span>
        </div>
        <div className="bg-white border border-slate-200 rounded-md px-2.5 py-2">
          <span className="block text-[10px] font-semibold uppercase text-slate-400">Spread Cap</span>
          <span className="font-mono font-semibold text-slate-800">
            {config.maxSpreadPoints} pts
          </span>
        </div>
        <div className="bg-white border border-slate-200 rounded-md px-2.5 py-2 col-span-2 sm:col-span-1">
          <span className="block text-[10px] font-semibold uppercase text-slate-400">Session</span>
          <span className="font-mono font-semibold text-slate-800">{sessionLabel}</span>
        </div>
      </div>

      {/* Direction Quick Selector (synced with Step 3 Authorized Order Types) */}
      <div className="flex flex-wrap items-center gap-3 text-xs">
        <span className="font-semibold text-slate-700">Trade Direction:</span>
        {(
          [
            { id: "all", label: "BUY & SELL" },
            { id: "buy", label: "BUY Only" },
            { id: "sell", label: "SELL Only" },
          ] as Array<{ id: AuthorizedOrders; label: string }>
        ).map((opt) => (
          <label
            key={opt.id}
            className="inline-flex items-center gap-1.5 text-slate-700 cursor-pointer"
          >
            <input
              type="radio"
              name="strategy-direction-sync"
              checked={config.authorizedOrders === opt.id}
              onChange={() => onChange({ ...config, authorizedOrders: opt.id })}
              className="w-3.5 h-3.5 accent-[#2572B8]"
            />
            <span>{opt.label}</span>
          </label>
        ))}
      </div>

      {isScalping ? (
        <div className="space-y-4 pt-1">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Trading Timeframe
              </label>
              <select
                value={scalping.timeframe}
                onChange={(e) => updateScalping("timeframe", e.target.value as "M1" | "M5")}
                className="w-full h-9 px-2.5 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2572B8]/30"
              >
                <option value="M1">M1 (Default)</option>
                <option value="M5">M5 (Optional)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Fast EMA Period
              </label>
              <input
                type="number"
                min={5}
                max={100}
                value={scalping.emaFastPeriod}
                onChange={(e) =>
                  updateScalping("emaFastPeriod", Math.max(5, Number(e.target.value) || 20))
                }
                className="w-full h-9 px-2.5 text-sm font-mono bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2572B8]/30"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Slow EMA Period
              </label>
              <input
                type="number"
                min={10}
                max={250}
                value={scalping.emaSlowPeriod}
                onChange={(e) =>
                  updateScalping("emaSlowPeriod", Math.max(10, Number(e.target.value) || 50))
                }
                className="w-full h-9 px-2.5 text-sm font-mono bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2572B8]/30"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                RSI Period
              </label>
              <input
                type="number"
                min={5}
                max={50}
                value={scalping.rsiPeriod}
                onChange={(e) =>
                  updateScalping("rsiPeriod", Math.max(5, Number(e.target.value) || 14))
                }
                className="w-full h-9 px-2.5 text-sm font-mono bg-white border border-slate-300 rounded-md text-slate-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                RSI Buy Min
              </label>
              <input
                type="number"
                min={30}
                max={75}
                value={scalping.rsiBuyMin}
                onChange={(e) => updateScalping("rsiBuyMin", Number(e.target.value) || 52)}
                className="w-full h-9 px-2.5 text-sm font-mono bg-white border border-slate-300 rounded-md text-slate-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                RSI Buy Max
              </label>
              <input
                type="number"
                min={50}
                max={90}
                value={scalping.rsiBuyMax}
                onChange={(e) => updateScalping("rsiBuyMax", Number(e.target.value) || 72)}
                className="w-full h-9 px-2.5 text-sm font-mono bg-white border border-slate-300 rounded-md text-slate-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                RSI Sell Min
              </label>
              <input
                type="number"
                min={10}
                max={50}
                value={scalping.rsiSellMin}
                onChange={(e) => updateScalping("rsiSellMin", Number(e.target.value) || 28)}
                className="w-full h-9 px-2.5 text-sm font-mono bg-white border border-slate-300 rounded-md text-slate-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                RSI Sell Max
              </label>
              <input
                type="number"
                min={25}
                max={70}
                value={scalping.rsiSellMax}
                onChange={(e) => updateScalping("rsiSellMax", Number(e.target.value) || 48)}
                className="w-full h-9 px-2.5 text-sm font-mono bg-white border border-slate-300 rounded-md text-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                ATR Period
              </label>
              <input
                type="number"
                min={5}
                max={50}
                value={scalping.atrPeriod}
                onChange={(e) =>
                  updateScalping("atrPeriod", Math.max(5, Number(e.target.value) || 14))
                }
                className="w-full h-9 px-2.5 text-sm font-mono bg-white border border-slate-300 rounded-md text-slate-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Min ATR (pts)
              </label>
              <input
                type="number"
                min={0}
                max={500}
                value={scalping.minAtrPoints}
                onChange={(e) =>
                  updateScalping("minAtrPoints", Math.max(0, Number(e.target.value) || 0))
                }
                className="w-full h-9 px-2.5 text-sm font-mono bg-white border border-slate-300 rounded-md text-slate-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Max ATR (pts)
              </label>
              <input
                type="number"
                min={10}
                max={2000}
                value={scalping.maxAtrPoints}
                onChange={(e) =>
                  updateScalping("maxAtrPoints", Math.max(10, Number(e.target.value) || 300))
                }
                className="w-full h-9 px-2.5 text-sm font-mono bg-white border border-slate-300 rounded-md text-slate-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                S/R Lookback
              </label>
              <input
                type="number"
                min={15}
                max={200}
                value={scalping.srLookbackBars}
                onChange={(e) =>
                  updateScalping("srLookbackBars", Math.max(15, Number(e.target.value) || 40))
                }
                className="w-full h-9 px-2.5 text-sm font-mono bg-white border border-slate-300 rounded-md text-slate-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                S/R Buffer (pts)
              </label>
              <input
                type="number"
                min={0}
                max={300}
                value={scalping.srBufferPoints}
                onChange={(e) =>
                  updateScalping("srBufferPoints", Math.max(0, Number(e.target.value) || 0))
                }
                className="w-full h-9 px-2.5 text-sm font-mono bg-white border border-slate-300 rounded-md text-slate-900"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={scalping.chopFilterEnabled}
                onChange={(e) => updateScalping("chopFilterEnabled", e.target.checked)}
                className="w-4 h-4 accent-[#2572B8] rounded"
              />
              <span>Avoid Choppy / Low-Momentum Markets</span>
            </label>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={scalping.requireCandleConfirmation}
                onChange={(e) => updateScalping("requireCandleConfirmation", e.target.checked)}
                className="w-4 h-4 accent-[#2572B8] rounded"
              />
              <span>Require Completed Candle Pattern Confirmation</span>
            </label>
            {scalping.requireCandleConfirmation && (
              <div className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                <span>Min Body %:</span>
                <input
                  type="number"
                  min={20}
                  max={85}
                  value={scalping.minCandleBodyPercent}
                  onChange={(e) =>
                    updateScalping(
                      "minCandleBodyPercent",
                      Math.min(85, Math.max(20, Number(e.target.value) || 45))
                    )
                  }
                  className="w-16 h-8 px-2 text-xs font-mono bg-white border border-slate-300 rounded"
                />
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4 pt-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Execution Timeframe
              </label>
              <select
                value={trendline.timeframe}
                onChange={(e) => updateTrendline("timeframe", e.target.value as "M1" | "M5")}
                className="w-full h-9 px-2.5 text-sm bg-white border border-slate-300 rounded-md text-slate-900"
              >
                <option value="M1">M1 (Default)</option>
                <option value="M5">M5 (Optional)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                HTF Direction Confirmation
              </label>
              <select
                value={trendline.htfConfirmation}
                onChange={(e) =>
                  updateTrendline("htfConfirmation", e.target.value as "none" | "M5")
                }
                className="w-full h-9 px-2.5 text-sm bg-white border border-slate-300 rounded-md text-slate-900"
              >
                <option value="M5">M5 Confirmation (Optional)</option>
                <option value="none">Disabled</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Swing Lookback Bars
              </label>
              <input
                type="number"
                min={30}
                max={250}
                value={trendline.swingLookbackBars}
                onChange={(e) =>
                  updateTrendline("swingLookbackBars", Math.max(30, Number(e.target.value) || 80))
                }
                className="w-full h-9 px-2.5 text-sm font-mono bg-white border border-slate-300 rounded-md text-slate-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Swing Pivot Strength
              </label>
              <input
                type="number"
                min={2}
                max={8}
                value={trendline.swingPivotStrength}
                onChange={(e) =>
                  updateTrendline(
                    "swingPivotStrength",
                    Math.min(8, Math.max(2, Number(e.target.value) || 3))
                  )
                }
                className="w-full h-9 px-2.5 text-sm font-mono bg-white border border-slate-300 rounded-md text-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Min Touches
              </label>
              <input
                type="number"
                min={2}
                max={5}
                value={trendline.minTrendlineTouches}
                onChange={(e) =>
                  updateTrendline(
                    "minTrendlineTouches",
                    Math.min(5, Math.max(2, Number(e.target.value) || 2))
                  )
                }
                className="w-full h-9 px-2.5 text-sm font-mono bg-white border border-slate-300 rounded-md text-slate-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Max Retest Bars
              </label>
              <input
                type="number"
                min={3}
                max={50}
                value={trendline.maxRetestBars}
                onChange={(e) =>
                  updateTrendline(
                    "maxRetestBars",
                    Math.min(50, Math.max(3, Number(e.target.value) || 15))
                  )
                }
                className="w-full h-9 px-2.5 text-sm font-mono bg-white border border-slate-300 rounded-md text-slate-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Retest Tol. (× ATR)
              </label>
              <input
                type="number"
                min={0.1}
                max={1.5}
                step={0.05}
                value={trendline.retestToleranceAtr}
                onChange={(e) =>
                  updateTrendline(
                    "retestToleranceAtr",
                    Math.min(1.5, Math.max(0.1, Number(e.target.value) || 0.35))
                  )
                }
                className="w-full h-9 px-2.5 text-sm font-mono bg-white border border-slate-300 rounded-md text-slate-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Min FVG Gap (pts)
              </label>
              <input
                type="number"
                min={1}
                max={200}
                value={trendline.fvgMinGapPoints}
                onChange={(e) =>
                  updateTrendline("fvgMinGapPoints", Math.max(1, Number(e.target.value) || 10))
                }
                className="w-full h-9 px-2.5 text-sm font-mono bg-white border border-slate-300 rounded-md text-slate-900"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={trendline.requireFvgOrDemandSupply}
                onChange={(e) => updateTrendline("requireFvgOrDemandSupply", e.target.checked)}
                className="w-4 h-4 accent-[#2572B8] rounded"
              />
              <span>Require FVG, Rejection, or Demand/Supply Zone on Retest</span>
            </label>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={trendline.requireConfirmationCandle}
                onChange={(e) => updateTrendline("requireConfirmationCandle", e.target.checked)}
                className="w-4 h-4 accent-[#2572B8] rounded"
              />
              <span>Require Completed Confirmation Candle Close</span>
            </label>
          </div>

          {/* Reversal Detection Sub-Panel */}
          <div className="pt-3 border-t border-slate-200/80 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={trendline.enableReversalDetection}
                  onChange={(e) => updateTrendline("enableReversalDetection", e.target.checked)}
                  className="w-4 h-4 accent-[#4A0D6B] rounded"
                />
                <span>Enable Multi-Factor Reversal Detection</span>
              </label>
              {trendline.enableReversalDetection && (
                <div className="inline-flex items-center gap-1.5 text-xs text-slate-700">
                  <span className="font-medium">Min Confirmations:</span>
                  <select
                    value={trendline.reversalMinConfluence}
                    onChange={(e) =>
                      updateTrendline("reversalMinConfluence", Number(e.target.value) || 2)
                    }
                    className="h-8 px-2 text-xs font-mono bg-white border border-slate-300 rounded"
                  >
                    <option value={2}>2 (Required Minimum)</option>
                    <option value={3}>3 (Stricter)</option>
                    <option value={4}>4 (Conservative)</option>
                  </select>
                </div>
              )}
            </div>

            {trendline.enableReversalDetection && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs text-slate-700">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={trendline.reversalLiquiditySweep}
                    onChange={(e) => updateTrendline("reversalLiquiditySweep", e.target.checked)}
                    className="w-3.5 h-3.5 accent-[#4A0D6B]"
                  />
                  <span>Liquidity Sweeps</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={trendline.reversalFalseBreakout}
                    onChange={(e) => updateTrendline("reversalFalseBreakout", e.target.checked)}
                    className="w-3.5 h-3.5 accent-[#4A0D6B]"
                  />
                  <span>False Breakouts</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={trendline.reversalEngulfingPinBar}
                    onChange={(e) => updateTrendline("reversalEngulfingPinBar", e.target.checked)}
                    className="w-3.5 h-3.5 accent-[#4A0D6B]"
                  />
                  <span>Engulfing &amp; Pin Bar Rejections</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={trendline.reversalBosChoch}
                    onChange={(e) => updateTrendline("reversalBosChoch", e.target.checked)}
                    className="w-3.5 h-3.5 accent-[#4A0D6B]"
                  />
                  <span>BOS &amp; CHOCH Structure Shifts</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={trendline.reversalFvgConfirm}
                    onChange={(e) => updateTrendline("reversalFvgConfirm", e.target.checked)}
                    className="w-3.5 h-3.5 accent-[#4A0D6B]"
                  />
                  <span>FVG Reversal Confirmation</span>
                </label>
              </div>
            )}
          </div>
        </div>
      )}

      <p className="text-[11px] text-slate-500 leading-relaxed pt-1 border-t border-slate-200/70">
        All signals are evaluated on completed candles with validated bar/buffer counts. Extra rules
        added in Step 3 act as optional additional filters. Always backtest on historical tick data
        and forward-test on a demo account — profitability is never guaranteed without testing.
      </p>
    </div>
  );
}
