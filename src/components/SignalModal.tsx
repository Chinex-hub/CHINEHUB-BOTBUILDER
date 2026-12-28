import { useState } from "react";
import { X } from "lucide-react";
import { getIndicatorDef, INDICATORS, TIMEFRAMES } from "../data/indicators";
import type { IndicatorId, SignalRule, TimeFrame } from "../types/bot";

interface SignalModalProps {
  kind: "entry" | "trend" | "exit";
  initial?: SignalRule | null;
  onClose: () => void;
  onSave: (rule: SignalRule) => void;
}

export function SignalModal({ kind, initial, onClose, onSave }: SignalModalProps) {
  const [indicatorId, setIndicatorId] = useState<IndicatorId>(initial?.indicatorId ?? "ma-cross");
  const def = getIndicatorDef(indicatorId);

  const ruleOptions =
    kind === "entry" ? def.entryRules : kind === "trend" ? def.trendRules : def.exitRules;

  const [timeframe, setTimeframe] = useState<TimeFrame>(initial?.timeframe ?? "CURRENT");
  const [rule, setRule] = useState<string>(initial?.rule ?? ruleOptions[0]);
  const [parameters, setParameters] = useState<string>(initial?.parameters ?? def.defaultParams);

  function handleIndicatorChange(nextId: IndicatorId) {
    const nextDef = getIndicatorDef(nextId);
    const nextRules =
      kind === "entry"
        ? nextDef.entryRules
        : kind === "trend"
          ? nextDef.trendRules
          : nextDef.exitRules;
    setIndicatorId(nextId);
    setRule(nextRules[0]);
    setParameters(nextDef.defaultParams);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    onSave({
      id: initial?.id ?? `${kind}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      indicatorId,
      indicatorName: def.name,
      timeframe,
      rule: rule.trim() || ruleOptions[0],
      parameters: parameters.trim() || def.defaultParams,
    });
  }

  const heading =
    kind === "entry"
      ? initial
        ? "Edit Entry Signal"
        : "Add Entry Signal"
      : kind === "trend"
        ? initial
          ? "Edit Trend Filter"
          : "Add Trend Filter"
        : initial
          ? "Edit Exit Signal"
          : "Add Exit Signal";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-3 sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="signal-modal-title"
        className="w-full max-w-xl max-h-[90dvh] flex flex-col bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-200 shrink-0">
          <h3 id="signal-modal-title" className="text-base font-semibold text-slate-900">
            {heading}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md hover:bg-slate-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label
                htmlFor="modal-indicator"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Indicator
              </label>
              <select
                id="modal-indicator"
                value={indicatorId}
                onChange={(e) => handleIndicatorChange(e.target.value as IndicatorId)}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2572B8]/30 focus:border-[#2572B8]"
              >
                {INDICATORS.map((ind) => (
                  <option key={ind.id} value={ind.id}>
                    {ind.name}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-xs text-slate-500">{def.shortDesc}</p>
            </div>

            <div>
              <label
                htmlFor="modal-timeframe"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Time Frame
              </label>
              <select
                id="modal-timeframe"
                value={timeframe}
                onChange={(e) => setTimeframe(e.target.value as TimeFrame)}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2572B8]/30 focus:border-[#2572B8]"
              >
                {TIMEFRAMES.map((tf) => (
                  <option key={tf} value={tf}>
                    {tf}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="modal-rule" className="block text-xs font-semibold text-slate-700 mb-1.5">
              {kind === "entry"
                ? "Buy & Sell Rule"
                : kind === "trend"
                  ? "Filter Rule"
                  : "Exit Rule"}
            </label>
            <select
              id="modal-rule"
              value={ruleOptions.includes(rule) ? rule : "__custom__"}
              onChange={(e) => {
                if (e.target.value !== "__custom__") {
                  setRule(e.target.value);
                }
              }}
              className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2572B8]/30 focus:border-[#2572B8] mb-2"
            >
              {ruleOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
              {!ruleOptions.includes(rule) && (
                <option value="__custom__">Custom rule condition</option>
              )}
            </select>
            <input
              type="text"
              value={rule}
              onChange={(e) => setRule(e.target.value)}
              placeholder="Or type a custom condition..."
              className="w-full h-9 px-3 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2572B8]/30 focus:border-[#2572B8]"
            />
          </div>

          <div>
            <label
              htmlFor="modal-params"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Input Parameters
            </label>
            <input
              id="modal-params"
              type="text"
              value={parameters}
              onChange={(e) => setParameters(e.target.value)}
              className="w-full h-10 px-3 text-xs font-mono bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2572B8]/30 focus:border-[#2572B8]"
            />
            <p className="mt-1 text-xs text-slate-500">
              All values listed here are exposed as editable Inputs in MetaTrader 5 / 4.
            </p>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-semibold text-white bg-[#2572B8] hover:bg-[#1E5F9B] rounded-md transition-colors whitespace-nowrap"
            >
              {initial ? "Save Changes" : "Add Signal"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
