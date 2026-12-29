import { Loader2, Settings, Sliders, Sparkles } from "lucide-react";
import { SAMPLE_IDEA_PROMPTS } from "../data/indicators";
import type { PlatformTarget } from "../types/bot";

interface IdeaBuilderViewProps {
  ideaText: string;
  botName: string;
  platform: PlatformTarget;
  isGenerating: boolean;
  statusText?: string;
  isParsing: boolean;
  error: string | null;
  editingBotName?: string | null;
  onIdeaChange: (val: string) => void;
  onBotNameChange: (val: string) => void;
  onPlatformChange: (val: PlatformTarget) => void;
  onCancelEditing?: () => void;
  onGenerateFromIdea: () => void;
  onSaveAsNew?: () => void;
  onAutoFillBuilder: () => void;
}

export function IdeaBuilderView({
  ideaText,
  botName,
  platform,
  isGenerating,
  statusText,
  isParsing,
  error,
  editingBotName,
  onIdeaChange,
  onBotNameChange,
  onPlatformChange,
  onCancelEditing,
  onGenerateFromIdea,
  onSaveAsNew,
  onAutoFillBuilder,
}: IdeaBuilderViewProps) {
  const busy = isGenerating || isParsing;

  return (
    <div className="space-y-5 max-w-[920px]">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
          AI Idea to Trading Bot
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Describe your trading strategy in plain English. Generate ready-to-compile MT5 / MT4
          Expert Advisor code immediately, or convert your idea into editable Step 1–4 rules.
        </p>
      </div>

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

      <section className="bg-white border border-slate-200/90 rounded-lg p-4 sm:p-7 space-y-5">
        {/* Idea Input */}
        <div>
          <label htmlFor="idea-prompt" className="block text-sm font-semibold text-slate-900 mb-2">
            Describe Your Trading Bot Idea
          </label>
          <textarea
            id="idea-prompt"
            rows={6}
            value={ideaText}
            onChange={(e) => onIdeaChange(e.target.value)}
            placeholder="Example: Build an MT5 bot for XAUUSD on M15. Buy when EMA 9 crosses above EMA 21 with RSI(14) above 50 and price above H1 EMA 200. Risk 1% per trade, stop loss at 1.5x ATR, take profit at 2x SL, break-even after 1R, London & New York sessions only."
            className="w-full px-4 py-3 text-sm leading-relaxed bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#4A0D6B]/25 focus:border-[#4A0D6B]"
          />
          <p className="mt-1.5 text-xs text-slate-500">
            Include your pair, timeframe, entry triggers, stop loss / take profit style, and risk
            rules for the most accurate code.
          </p>
        </div>

        {/* Example Prompts */}
        <div>
          <p className="text-xs font-semibold text-slate-700 mb-2">Quick Strategy Examples</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {SAMPLE_IDEA_PROMPTS.map((sample) => (
              <button
                key={sample.title}
                type="button"
                onClick={() => {
                  onIdeaChange(sample.prompt);
                  onPlatformChange(sample.platform);
                }}
                className="text-left p-3 rounded-md border border-slate-200 hover:border-[#4A0D6B]/40 hover:bg-[#4A0D6B]/[0.02] transition-colors"
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-xs font-semibold text-slate-900 truncate">
                    {sample.title}
                  </span>
                  <span className="text-[11px] font-mono text-slate-500 uppercase shrink-0">
                    {sample.platform}
                  </span>
                </div>
                <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                  {sample.prompt}
                </p>
              </button>
            ))}
          </div>
        </div>

        {/* Target Platform & Optional Name */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-100">
          <div>
            <span className="block text-xs font-semibold text-slate-700 mb-2">Target Platform</span>
            <div className="flex flex-wrap items-center gap-4">
              {(
                [
                  { id: "mt5", label: "MT5 (.mq5)" },
                  { id: "mt4", label: "MT4 (.mq4)" },
                  { id: "both", label: "Both" },
                ] as Array<{ id: PlatformTarget; label: string }>
              ).map((opt) => (
                <label
                  key={opt.id}
                  className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer"
                >
                  <input
                    type="radio"
                    name="idea-platform"
                    checked={platform === opt.id}
                    onChange={() => onPlatformChange(opt.id)}
                    className="w-4 h-4 accent-[#4A0D6B]"
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor="idea-bot-name"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Bot Name (Optional)
            </label>
            <input
              id="idea-bot-name"
              type="text"
              value={botName}
              onChange={(e) => onBotNameChange(e.target.value)}
              placeholder="Auto-named from your strategy"
              className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#4A0D6B]/25 focus:border-[#4A0D6B]"
            />
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="bg-red-50 border border-red-200 text-red-800 rounded-md px-4 py-3 text-sm"
          >
            <strong className="font-semibold">Error: </strong>
            {error}
          </div>
        )}

        {/* Action Bar */}
        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3 pt-2">
          <button
            type="button"
            disabled={busy || !ideaText.trim()}
            onClick={onGenerateFromIdea}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-[#45A852] hover:bg-[#388E43] disabled:opacity-60 disabled:cursor-not-allowed rounded-md transition-colors whitespace-nowrap w-full sm:w-auto"
          >
            {isGenerating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                <span className="truncate max-w-[260px] sm:max-w-none">
                  {statusText || "Generating EA Code..."}
                </span>
              </>
            ) : (
              <>
                <Settings className="w-4 h-4 shrink-0" />
                <span>{editingBotName ? "Save Changes & Rebuild" : "Build the Bot"}</span>
              </>
            )}
          </button>

          {editingBotName && onSaveAsNew && (
            <button
              type="button"
              disabled={busy || !ideaText.trim()}
              onClick={onSaveAsNew}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-[#4A0D6B] bg-white border border-[#4A0D6B]/30 hover:bg-[#4A0D6B]/[0.04] disabled:opacity-60 disabled:cursor-not-allowed rounded-md transition-colors whitespace-nowrap w-full sm:w-auto"
            >
              <span>Save as New Copy</span>
            </button>
          )}

          <button
            type="button"
            disabled={busy || !ideaText.trim()}
            onClick={onAutoFillBuilder}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-[#4A0D6B] bg-white border border-[#4A0D6B]/30 hover:bg-[#4A0D6B]/[0.04] disabled:opacity-60 disabled:cursor-not-allowed rounded-md transition-colors whitespace-nowrap w-full sm:w-auto"
          >
            {isParsing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                <span>Mapping to Steps...</span>
              </>
            ) : (
              <>
                <Sliders className="w-4 h-4 shrink-0" />
                <span>Auto-Fill Visual Builder</span>
              </>
            )}
          </button>
        </div>
      </section>

      <div className="flex items-start gap-2.5 text-xs text-slate-600 px-1">
        <Sparkles className="w-4 h-4 text-[#4A0D6B] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          Tip: Use <strong className="text-slate-800">Auto-Fill Visual Builder</strong> if you want
          to inspect and tweak exact indicator periods, Stop Loss rules, and session times before
          downloading your `.mq5` or `.mq4` file.
        </p>
      </div>
    </div>
  );
}
