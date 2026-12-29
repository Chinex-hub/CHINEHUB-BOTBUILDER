import { useState } from "react";
import type { TimeFrame } from "../../types/bot";
import type { CloudBotItem, CloudTradingConfig } from "../../types/cloud";
import { CLOUD_INSTRUMENTS, CLOUD_TIMEFRAMES } from "./cloudConstants";

interface CloudConfigSectionProps {
  bots: CloudBotItem[];
  config: CloudTradingConfig;
  onApplyConfig: (next: CloudTradingConfig) => void;
}

export function CloudConfigSection({
  bots,
  config,
  onApplyConfig,
}: CloudConfigSectionProps) {
  const [draft, setDraft] = useState<CloudTradingConfig>(config);
  const [prevConfigBotId, setPrevConfigBotId] = useState<string>(config.botId);
  const [error, setError] = useState<string | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);

  // Keep selected bot synced when user clicks "Configure" in My Trading Bots
  if (config.botId !== prevConfigBotId) {
    setPrevConfigBotId(config.botId);
    setDraft((curr) => ({ ...curr, botId: config.botId }));
  }

  const maxSimultaneousRisk = draft.riskPercent * draft.maxSimultaneousTrades;
  const exceedsDailyLimit = maxSimultaneousRisk > draft.maxDailyDrawdown;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSavedMessage(null);

    if (!draft.botId) {
      setError("Please select a trading bot before applying the configuration.");
      return;
    }
    if (draft.riskPercent <= 0 || draft.riskPercent > 10) {
      setError("Risk percentage must be between 0.1% and 10%.");
      return;
    }
    if (draft.maxDailyDrawdown <= 0 || draft.maxDailyDrawdown > 50) {
      setError("Maximum daily drawdown must be between 0.5% and 50%.");
      return;
    }
    if (draft.maxSimultaneousTrades < 1 || draft.maxSimultaneousTrades > 20) {
      setError("Maximum simultaneous trades must be between 1 and 20.");
      return;
    }

    setError(null);
    onApplyConfig(draft);
    setSavedMessage(
      "Demo configuration applied to Cloud Terminal CXH-MT5-DEMO-01 (no live execution)."
    );
  }

  return (
    <section
      aria-labelledby="cloud-config-heading"
      className="bg-white border border-slate-200/90 rounded-lg p-4 sm:p-6 space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 pb-4 border-b border-slate-100">
        <div>
          <h2 id="cloud-config-heading" className="font-display text-base font-semibold text-slate-900">
            Trading Configuration
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Assign a bot, instrument, timeframe, and risk guardrails to your demonstration slot.
          </p>
        </div>
        <span className="text-xs font-medium text-amber-800 whitespace-nowrap">
          Demonstration Only
        </span>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 max-w-3xl">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-1">
            <label
              htmlFor="cloud-cfg-bot"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Select Bot
            </label>
            <select
              id="cloud-cfg-bot"
              value={draft.botId}
              onChange={(e) => setDraft((d) => ({ ...d, botId: e.target.value }))}
              className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2572B8]/30 focus:border-[#2572B8]"
            >
              <option value="">Choose a bot...</option>
              {bots.map((bot) => (
                <option key={bot.id} value={bot.id}>
                  {bot.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="cloud-cfg-instrument"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Trading Instrument
            </label>
            <select
              id="cloud-cfg-instrument"
              value={draft.instrument}
              onChange={(e) => setDraft((d) => ({ ...d, instrument: e.target.value }))}
              className="w-full h-10 px-3 text-sm font-mono bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2572B8]/30 focus:border-[#2572B8]"
            >
              {CLOUD_INSTRUMENTS.map((sym) => (
                <option key={sym} value={sym}>
                  {sym}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="cloud-cfg-timeframe"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Timeframe
            </label>
            <select
              id="cloud-cfg-timeframe"
              value={draft.timeframe}
              onChange={(e) =>
                setDraft((d) => ({ ...d, timeframe: e.target.value as TimeFrame }))
              }
              className="w-full h-10 px-3 text-sm font-mono bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2572B8]/30 focus:border-[#2572B8]"
            >
              {CLOUD_TIMEFRAMES.map((tf) => (
                <option key={tf} value={tf}>
                  {tf}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label
              htmlFor="cloud-cfg-risk"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Risk Percentage (%)
            </label>
            <input
              id="cloud-cfg-risk"
              type="number"
              step="0.1"
              min="0.1"
              max="10"
              value={draft.riskPercent}
              onChange={(e) =>
                setDraft((d) => ({ ...d, riskPercent: Number(e.target.value) || 0.1 }))
              }
              className="w-full h-10 px-3 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2572B8]/30 focus:border-[#2572B8]"
            />
          </div>

          <div>
            <label
              htmlFor="cloud-cfg-dd"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Max Daily Drawdown (%)
            </label>
            <input
              id="cloud-cfg-dd"
              type="number"
              step="0.5"
              min="0.5"
              max="50"
              value={draft.maxDailyDrawdown}
              onChange={(e) =>
                setDraft((d) => ({ ...d, maxDailyDrawdown: Number(e.target.value) || 1 }))
              }
              className="w-full h-10 px-3 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2572B8]/30 focus:border-[#2572B8]"
            />
          </div>

          <div>
            <label
              htmlFor="cloud-cfg-trades"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Max Simultaneous Trades
            </label>
            <input
              id="cloud-cfg-trades"
              type="number"
              step="1"
              min="1"
              max="20"
              value={draft.maxSimultaneousTrades}
              onChange={(e) =>
                setDraft((d) => ({
                  ...d,
                  maxSimultaneousTrades: Math.max(1, Math.round(Number(e.target.value) || 1)),
                }))
              }
              className="w-full h-10 px-3 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2572B8]/30 focus:border-[#2572B8]"
            />
          </div>
        </div>

        <p className={`text-xs leading-relaxed ${exceedsDailyLimit ? "text-amber-800" : "text-slate-500"}`}>
          Theoretical worst-case open risk across{" "}
          <span className="font-mono tabular-nums">{draft.maxSimultaneousTrades}</span> simultaneous
          trades:{" "}
          <span className="font-mono tabular-nums font-semibold">
            {maxSimultaneousRisk.toFixed(1)}%
          </span>
          {exceedsDailyLimit
            ? ` (exceeds your ${draft.maxDailyDrawdown.toFixed(1)}% daily drawdown cap — consider lowering risk or max trades).`
            : ` (within your ${draft.maxDailyDrawdown.toFixed(1)}% daily drawdown cap).`}
        </p>

        {error && (
          <div
            role="alert"
            className="bg-red-50 border border-red-200 text-red-800 rounded-md px-3.5 py-2.5 text-xs"
          >
            {error}
          </div>
        )}

        {savedMessage && (
          <div className="bg-blue-50 border border-blue-200 text-blue-900 rounded-md px-3.5 py-2.5 text-xs">
            {savedMessage}
          </div>
        )}

        <div className="pt-1">
          <button
            type="submit"
            className="inline-flex items-center justify-center px-5 py-2.5 text-sm font-semibold text-white bg-[#2572B8] hover:bg-[#1E5F9B] rounded-md transition-colors whitespace-nowrap"
          >
            Apply Demo Configuration
          </button>
        </div>
      </form>
    </section>
  );
}
