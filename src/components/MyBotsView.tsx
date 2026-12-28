import { useMemo, useState } from "react";
import { Download, Eye, PlusCircle, Search, Sliders, Trash2 } from "lucide-react";
import { strategyLabel } from "../data/indicators";
import type { AppView, PlatformTarget, SavedBotRecord } from "../types/bot";
import { sanitizeFileName, triggerTextDownload } from "../utils/storage";

interface MyBotsViewProps {
  bots: SavedBotRecord[];
  onOpenBot: (bot: SavedBotRecord) => void;
  onEditBot: (bot: SavedBotRecord) => void;
  onDeleteBot: (id: string) => void;
  onNavigate: (view: AppView) => void;
}

export function MyBotsView({
  bots,
  onOpenBot,
  onEditBot,
  onDeleteBot,
  onNavigate,
}: MyBotsViewProps) {
  const [search, setSearch] = useState("");
  const [platformFilter, setPlatformFilter] = useState<"all" | PlatformTarget>("all");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bots.filter((bot) => {
      if (platformFilter !== "all" && bot.platform !== platformFilter) return false;
      if (!q) return true;
      return (
        bot.name.toLowerCase().includes(q) ||
        bot.result.botName.toLowerCase().includes(q) ||
        strategyLabel(bot.strategyType).toLowerCase().includes(q)
      );
    });
  }, [bots, search, platformFilter]);

  return (
    <div className="space-y-5 max-w-[1040px]">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
            My Bots
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            All generated MetaTrader 5 and MetaTrader 4 bots saved in this browser.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate("builder")}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#45A852] hover:bg-[#388E43] rounded-md transition-colors whitespace-nowrap shrink-0"
        >
          <PlusCircle className="w-4 h-4" />
          <span>Create New Bot</span>
        </button>
      </div>

      {bots.length === 0 ? (
        <div className="bg-white border border-slate-200/90 rounded-lg p-6 sm:p-10 text-center space-y-4">
          <p className="font-display text-lg font-semibold text-slate-900">No bots built yet</p>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Create your first Expert Advisor using the 4-step indicator configurator or describe
            your trading idea in plain English.
          </p>
          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center justify-center gap-2.5 sm:gap-3 pt-1">
            <button
              type="button"
              onClick={() => onNavigate("builder")}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-[#45A852] hover:bg-[#388E43] rounded-md transition-colors whitespace-nowrap"
            >
              Open Indicator Builder
            </button>
            <button
              type="button"
              onClick={() => onNavigate("idea")}
              className="px-5 py-2.5 text-sm font-semibold text-[#4A0D6B] bg-white border border-[#4A0D6B]/30 hover:bg-[#4A0D6B]/[0.04] rounded-md transition-colors whitespace-nowrap"
            >
              Try AI Idea to Bot
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200/90 rounded-lg overflow-hidden">
          {/* Toolbar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 sm:p-4 border-b border-slate-200">
            <div className="relative flex-1 sm:max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search bots by name or strategy..."
                className="w-full h-9 pl-9 pr-3 text-sm bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2572B8]/30 focus:bg-white"
              />
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md max-w-full overflow-x-auto self-start sm:self-auto">
              {(
                [
                  { id: "all", label: "All" },
                  { id: "mt5", label: "MT5" },
                  { id: "mt4", label: "MT4" },
                  { id: "both", label: "Both" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setPlatformFilter(tab.id)}
                  className={`px-3 py-1 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 ${
                    platformFilter === tab.id
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Mobile Stacked Card List */}
          <div className="md:hidden divide-y divide-slate-200">
            {filtered.length === 0 ? (
              <p className="py-8 px-4 text-center text-sm text-slate-500">
                No bots match your search filter.
              </p>
            ) : (
              filtered.map((bot) => {
                const safeName = sanitizeFileName(bot.result.botName || bot.name);
                return (
                  <div key={bot.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenBot(bot)}
                        className="font-semibold text-sm text-slate-900 hover:text-[#4A0D6B] text-left break-all"
                      >
                        {safeName}
                      </button>
                      <span className="text-[11px] font-mono font-semibold text-[#4A0D6B] bg-[#4A0D6B]/[0.07] px-2 py-0.5 rounded uppercase shrink-0">
                        {bot.platform === "both" ? "MT5 + MT4" : bot.platform}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                      <span>{strategyLabel(bot.strategyType)}</span>
                      <span aria-hidden="true" className="text-slate-300">·</span>
                      <span>{bot.sourceMode === "idea" ? "AI Idea" : "Indicator Builder"}</span>
                      <span aria-hidden="true" className="text-slate-300">·</span>
                      <span className="tabular-nums text-slate-500">
                        {new Date(bot.updatedAt).toLocaleDateString()}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onOpenBot(bot)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#4A0D6B] bg-purple-50 hover:bg-purple-100 rounded-md transition-colors"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Inspect</span>
                      </button>
                      {bot.config && (
                        <button
                          type="button"
                          onClick={() => onEditBot(bot)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#2572B8] bg-blue-50 hover:bg-blue-100 rounded-md transition-colors"
                        >
                          <Sliders className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          if (bot.result.mq5Code) {
                            triggerTextDownload(`${safeName}.mq5`, bot.result.mq5Code);
                          }
                          if (bot.result.mq4Code) {
                            triggerTextDownload(`${safeName}.mq4`, bot.result.mq4Code);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#388E43] bg-green-50 hover:bg-green-100 rounded-md transition-colors"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteBot(bot.id)}
                        aria-label={`Delete ${safeName}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-600 bg-red-50 hover:bg-red-100 rounded-md transition-colors ml-auto"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Desktop Table View */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-700 tracking-wide">
                  <th className="py-2.5 px-4">Bot Name</th>
                  <th className="py-2.5 px-4">Strategy</th>
                  <th className="py-2.5 px-4">Platform</th>
                  <th className="py-2.5 px-4">Source</th>
                  <th className="py-2.5 px-4 text-right">Updated</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm text-slate-700">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-sm text-slate-500">
                      No bots match your search filter.
                    </td>
                  </tr>
                ) : (
                  filtered.map((bot) => {
                    const safeName = sanitizeFileName(bot.result.botName || bot.name);
                    return (
                      <tr key={bot.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-4 font-semibold text-slate-900">
                          <button
                            type="button"
                            onClick={() => onOpenBot(bot)}
                            className="hover:text-[#4A0D6B] hover:underline underline-offset-2 text-left"
                          >
                            {safeName}
                          </button>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600">
                          {strategyLabel(bot.strategyType)}
                        </td>
                        <td className="py-3 px-4 text-xs font-mono text-slate-800 uppercase">
                          {bot.platform === "both" ? "MT5 + MT4" : bot.platform}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600">
                          {bot.sourceMode === "idea" ? "AI Idea" : "Indicator Builder"}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-500 text-right tabular-nums">
                          {new Date(bot.updatedAt).toLocaleDateString()}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => onOpenBot(bot)}
                              title="Inspect code"
                              aria-label={`Inspect ${safeName}`}
                              className="p-1.5 text-slate-500 hover:text-[#4A0D6B] hover:bg-purple-50 rounded transition-colors"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            {bot.config && (
                              <button
                                type="button"
                                onClick={() => onEditBot(bot)}
                                title="Edit rules in builder"
                                aria-label={`Edit ${safeName}`}
                                className="p-1.5 text-slate-500 hover:text-[#2572B8] hover:bg-blue-50 rounded transition-colors"
                              >
                                <Sliders className="w-4 h-4" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                if (bot.result.mq5Code) {
                                  triggerTextDownload(`${safeName}.mq5`, bot.result.mq5Code);
                                }
                                if (bot.result.mq4Code) {
                                  triggerTextDownload(`${safeName}.mq4`, bot.result.mq4Code);
                                }
                              }}
                              title="Download source file(s)"
                              aria-label={`Download ${safeName}`}
                              className="p-1.5 text-slate-500 hover:text-[#45A852] hover:bg-green-50 rounded transition-colors"
                            >
                              <Download className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteBot(bot.id)}
                              title="Delete bot"
                              aria-label={`Delete ${safeName}`}
                              className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
