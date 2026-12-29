import { useMemo, useState } from "react";
import { PlusCircle, Search, Sliders } from "lucide-react";
import type { AppView } from "../../types/bot";
import type { CloudBotItem } from "../../types/cloud";
import { deploymentStatusClass, deploymentStatusLabel } from "./cloudConstants";

interface CloudBotsSectionProps {
  bots: CloudBotItem[];
  selectedBotId: string;
  onConfigureBot: (botId: string) => void;
  onNavigateApp: (view: AppView) => void;
}

export function CloudBotsSection({
  bots,
  selectedBotId,
  onConfigureBot,
  onNavigateApp,
}: CloudBotsSectionProps) {
  const [search, setSearch] = useState("");
  const [sourceFilter, setSourceFilter] = useState<"all" | "saved-local" | "demo-template">("all");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bots.filter((bot) => {
      if (sourceFilter !== "all" && bot.source !== sourceFilter) return false;
      if (!q) return true;
      return (
        bot.name.toLowerCase().includes(q) ||
        bot.strategyLabel.toLowerCase().includes(q) ||
        bot.supportedInstruments.some((i) => i.toLowerCase().includes(q))
      );
    });
  }, [bots, search, sourceFilter]);

  return (
    <section
      aria-labelledby="cloud-bots-heading"
      className="bg-white border border-slate-200/90 rounded-lg overflow-hidden"
    >
      <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 id="cloud-bots-heading" className="font-display text-base font-semibold text-slate-900">
            My Trading Bots
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Pulls your generated bots from My Bots (read-only) alongside reference demo templates.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigateApp("builder")}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#45A852] hover:bg-[#388E43] rounded-md transition-colors whitespace-nowrap shrink-0"
        >
          <PlusCircle className="w-3.5 h-3.5" />
          <span>Build New Bot</span>
        </button>
      </div>

      {/* Filter Toolbar */}
      <div className="px-4 sm:px-6 py-3 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 sm:max-w-xs">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by name, strategy, or pair..."
            className="w-full h-9 pl-9 pr-3 text-sm bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2572B8]/30 focus:bg-white"
          />
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md max-w-full overflow-x-auto self-start sm:self-auto">
          {(
            [
              { id: "all", label: "All Bots" },
              { id: "saved-local", label: "My Saved Bots" },
              { id: "demo-template", label: "Demo Templates" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSourceFilter(tab.id)}
              className={`px-3 py-1 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 ${
                sourceFilter === tab.id
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Mobile Card List */}
      <div className="md:hidden divide-y divide-slate-200">
        {filtered.length === 0 ? (
          <p className="py-8 px-4 text-center text-sm text-slate-500">
            No trading bots match your current filter.
          </p>
        ) : (
          filtered.map((bot) => {
            const isSelected = bot.id === selectedBotId;
            return (
              <div
                key={bot.id}
                className={`p-4 space-y-2.5 ${isSelected ? "bg-[#4A0D6B]/[0.02]" : "bg-white"}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 break-all">{bot.name}</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {bot.source === "saved-local" ? "Saved in My Bots" : "Demo template"}
                      <span aria-hidden="true"> · </span>
                      {bot.platform.toUpperCase()}
                      <span aria-hidden="true"> · </span>
                      {bot.strategyLabel}
                    </p>
                  </div>
                  <span
                    className={`text-xs font-semibold shrink-0 whitespace-nowrap ${deploymentStatusClass(
                      bot.deploymentStatus
                    )}`}
                  >
                    {deploymentStatusLabel(bot.deploymentStatus)}
                  </span>
                </div>

                <div className="text-xs text-slate-600 space-y-1">
                  <p>
                    <span className="font-semibold text-slate-700">Instruments: </span>
                    <span className="font-mono">{bot.supportedInstruments.join(", ")}</span>
                  </p>
                  <p>
                    <span className="font-semibold text-slate-700">Timeframes: </span>
                    <span className="font-mono">{bot.supportedTimeframes.join(", ")}</span>
                  </p>
                </div>

                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => onConfigureBot(bot.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#2572B8] bg-blue-50 hover:bg-blue-100 rounded-md transition-colors whitespace-nowrap"
                  >
                    <Sliders className="w-3.5 h-3.5" />
                    <span>{isSelected ? "Edit Configuration" : "Configure for Cloud"}</span>
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Desktop Table */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
              <th className="py-2.5 px-5">Bot Name</th>
              <th className="py-2.5 px-4">Supported Instruments</th>
              <th className="py-2.5 px-4">Supported Timeframes</th>
              <th className="py-2.5 px-4">Deployment Status</th>
              <th className="py-2.5 px-5 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-sm text-slate-700">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-8 text-center text-sm text-slate-500">
                  No trading bots match your current filter.
                </td>
              </tr>
            ) : (
              filtered.map((bot) => {
                const isSelected = bot.id === selectedBotId;
                return (
                  <tr
                    key={bot.id}
                    className={
                      isSelected
                        ? "bg-[#4A0D6B]/[0.03]"
                        : "hover:bg-slate-50/70 transition-colors"
                    }
                  >
                    <td className="py-3 px-5">
                      <p className="font-semibold text-slate-900">{bot.name}</p>
                      <p className="text-xs text-slate-500">
                        {bot.source === "saved-local" ? "Saved in My Bots" : "Demo template"}
                        <span aria-hidden="true"> · </span>
                        {bot.platform === "both" ? "MT5 + MT4" : bot.platform.toUpperCase()}
                        <span aria-hidden="true"> · </span>
                        {bot.strategyLabel}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-xs font-mono text-slate-700">
                      {bot.supportedInstruments.join(", ")}
                    </td>
                    <td className="py-3 px-4 text-xs font-mono text-slate-700">
                      {bot.supportedTimeframes.join(", ")}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`text-xs font-semibold whitespace-nowrap ${deploymentStatusClass(
                          bot.deploymentStatus
                        )}`}
                      >
                        {deploymentStatusLabel(bot.deploymentStatus)}
                      </span>
                    </td>
                    <td className="py-3 px-5 text-right">
                      <button
                        type="button"
                        onClick={() => onConfigureBot(bot.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#2572B8] hover:bg-blue-50 rounded-md transition-colors whitespace-nowrap"
                      >
                        <Sliders className="w-3.5 h-3.5" />
                        <span>{isSelected ? "Configured" : "Configure"}</span>
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
