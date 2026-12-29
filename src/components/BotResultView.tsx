import { useMemo, useState } from "react";
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  FileCode2,
  Loader2,
  Pencil,
  Save,
  Send,
  Sliders,
  X,
} from "lucide-react";
import { buildPresetSetFile, strategyLabel } from "../data/indicators";
import type { SavedBotRecord } from "../types/bot";
import { buildInstallChecklist, sanitizeFileName, triggerTextDownload } from "../utils/storage";

interface BotResultViewProps {
  bot: SavedBotRecord;
  isRefining: boolean;
  refineError: string | null;
  onRefine: (instruction: string) => void;
  onRename: (newName: string) => void;
  onUpdateCode: (tab: "mq5" | "mq4", code: string) => void;
  onEditInBuilder: (bot: SavedBotRecord) => void;
  onBackToList: () => void;
}

type CodeTab = "mq5" | "mq4" | "set" | "install";

export function BotResultView({
  bot,
  isRefining,
  refineError,
  onRefine,
  onRename,
  onUpdateCode,
  onEditInBuilder,
  onBackToList,
}: BotResultViewProps) {
  const hasMq5 = Boolean(bot.result.mq5Code && bot.result.mq5Code.trim().length > 0);
  const hasMq4 = Boolean(bot.result.mq4Code && bot.result.mq4Code.trim().length > 0);

  const [activeTab, setActiveTab] = useState<CodeTab>(hasMq5 ? "mq5" : "mq4");
  const [copied, setCopied] = useState(false);
  const [instruction, setInstruction] = useState("");
  const [isRenaming, setIsRenaming] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [isEditingCode, setIsEditingCode] = useState(false);
  const [draftCode, setDraftCode] = useState("");

  const safeName = sanitizeFileName(bot.result.botName || bot.name);
  const canEditActiveCode = activeTab === "mq5" || activeTab === "mq4";

  const presetSourceCode = hasMq5 ? bot.result.mq5Code : bot.result.mq4Code;
  const presetContent = useMemo(
    () => buildPresetSetFile(presetSourceCode, safeName),
    [presetSourceCode, safeName]
  );

  const checklistContent = useMemo(
    () => buildInstallChecklist(safeName, bot.platform),
    [safeName, bot.platform]
  );

  const displayedCode =
    activeTab === "mq5"
      ? bot.result.mq5Code
      : activeTab === "mq4"
        ? bot.result.mq4Code
        : activeTab === "set"
          ? presetContent
          : checklistContent;

  const lineCount = displayedCode ? displayedCode.split("\n").length : 0;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(displayedCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback ignored cleanly
    }
  }

  function handleDownloadCurrent() {
    if (activeTab === "mq5" && hasMq5) {
      triggerTextDownload(`${safeName}.mq5`, bot.result.mq5Code);
    } else if (activeTab === "mq4" && hasMq4) {
      triggerTextDownload(`${safeName}.mq4`, bot.result.mq4Code);
    } else if (activeTab === "set") {
      const suffix = hasMq5 ? "MT5" : "MT4";
      triggerTextDownload(`${safeName}_${suffix}.set`, presetContent);
    } else {
      triggerTextDownload(`${safeName}_Install_Guide.txt`, checklistContent);
    }
  }

  function handleRefineSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!instruction.trim() || isRefining) return;
    onRefine(instruction.trim());
    setInstruction("");
  }

  return (
    <div className="space-y-5 max-w-[1040px]">
      {/* Breadcrumb / Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="space-y-1">
          <button
            type="button"
            onClick={onBackToList}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2572B8] hover:text-[#1E5F9B] mb-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to My Bots</span>
          </button>
          {isRenaming ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!draftName.trim()) return;
                onRename(draftName);
                setIsRenaming(false);
              }}
              className="flex flex-wrap items-center gap-2 py-0.5"
            >
              <input
                type="text"
                autoFocus
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                aria-label="New bot name"
                className="h-9 px-3 text-base font-display font-bold text-slate-900 bg-white border border-[#2572B8] rounded-md focus:outline-none focus:ring-2 focus:ring-[#2572B8]/30"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#45A852] hover:bg-[#388E43] rounded-md"
              >
                <Save className="w-3.5 h-3.5" />
                Save
              </button>
              <button
                type="button"
                onClick={() => setIsRenaming(false)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-600 bg-white border border-slate-300 hover:bg-slate-50 rounded-md"
              >
                <X className="w-3.5 h-3.5" />
                Cancel
              </button>
            </form>
          ) : (
            <div className="flex items-center gap-2">
              <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight break-words">
                {safeName}
              </h1>
              <button
                type="button"
                onClick={() => {
                  setDraftName(safeName);
                  setIsRenaming(true);
                }}
                title="Rename bot"
                aria-label="Rename bot"
                className="p-1.5 text-slate-400 hover:text-[#2572B8] hover:bg-blue-50 rounded transition-colors shrink-0"
              >
                <Pencil className="w-4 h-4" />
              </button>
            </div>
          )}
          <p className="text-xs text-slate-500">
            <span>{bot.platform === "both" ? "MT5 & MT4" : bot.platform.toUpperCase()}</span>
            <span aria-hidden="true"> · </span>
            <span>{strategyLabel(bot.strategyType)}</span>
            <span aria-hidden="true"> · </span>
            <span>
              {bot.sourceMode === "idea" ? "Built from AI Idea" : "Built with Visual Indicators"}
            </span>
            <span aria-hidden="true"> · </span>
            <span className="tabular-nums">
              Updated {new Date(bot.updatedAt).toLocaleDateString()}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => onEditInBuilder(bot)}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap flex-1 sm:flex-none"
          >
            <Sliders className="w-3.5 h-3.5 shrink-0" />
            <span>{bot.config ? "Edit Rules" : "Edit Idea"}</span>
          </button>
          {hasMq5 && (
            <button
              type="button"
              onClick={() => triggerTextDownload(`${safeName}.mq5`, bot.result.mq5Code)}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#45A852] hover:bg-[#388E43] rounded-md transition-colors whitespace-nowrap flex-1 sm:flex-none"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>Download .mq5</span>
            </button>
          )}
          {hasMq4 && (
            <button
              type="button"
              onClick={() => triggerTextDownload(`${safeName}.mq4`, bot.result.mq4Code)}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#2572B8] hover:bg-[#1E5F9B] rounded-md transition-colors whitespace-nowrap flex-1 sm:flex-none"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>Download .mq4</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (hasMq5) {
                triggerTextDownload(
                  `${safeName}_MT5.set`,
                  buildPresetSetFile(bot.result.mq5Code, safeName)
                );
              }
              if (hasMq4) {
                triggerTextDownload(
                  `${safeName}_MT4.set`,
                  buildPresetSetFile(bot.result.mq4Code, safeName)
                );
              }
            }}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap flex-1 sm:flex-none"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>Download .set</span>
          </button>
        </div>
      </div>

      {/* Summary & Rules */}
      <section className="bg-white border border-slate-200/90 rounded-lg p-4 sm:p-6 space-y-5">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 mb-1.5">Strategy Summary</h2>
          <p className="text-sm text-slate-700 leading-relaxed">{bot.result.strategySummary}</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-slate-100">
          <div>
            <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wide mb-2">
              Implemented Trading Rules
            </h3>
            <ul className="space-y-1.5 text-sm text-slate-700 list-disc pl-5">
              {bot.result.keyRules.map((rule, i) => (
                <li key={i} className="leading-snug">
                  {rule}
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wide mb-2">
              Exposed MetaTrader Inputs
            </h3>
            <div className="space-y-1.5 max-h-48 overflow-y-auto custom-scrollbar pr-1">
              {bot.result.inputNotes.map((note, i) => (
                <div key={i} className="text-xs leading-relaxed">
                  <span className="font-mono font-semibold text-[#4A0D6B]">{note.name}</span>
                  <span className="text-slate-400"> — </span>
                  <span className="text-slate-600">{note.description}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {bot.result.warnings.length > 0 && (
          <div className="pt-4 border-t border-slate-100">
            <h3 className="text-xs font-bold text-amber-800 mb-1.5">Testing & Deployment Notes</h3>
            <ul className="space-y-1 text-xs text-amber-900/90 list-disc pl-5">
              {bot.result.warnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Code Viewer Card */}
      <section className="bg-white border border-slate-200/90 rounded-lg overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5 sm:gap-3 px-3 sm:px-4 py-3 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-1 bg-slate-200/70 p-1 rounded-md max-w-full overflow-x-auto">
            {hasMq5 && (
              <button
                type="button"
                onClick={() => {
                  setIsEditingCode(false);
                  setActiveTab("mq5");
                }}
                className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap ${
                  activeTab === "mq5"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                MT5 (.mq5)
              </button>
            )}
            {hasMq4 && (
              <button
                type="button"
                onClick={() => {
                  setIsEditingCode(false);
                  setActiveTab("mq4");
                }}
                className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap ${
                  activeTab === "mq4"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                MT4 (.mq4)
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setIsEditingCode(false);
                setActiveTab("set");
              }}
              className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap ${
                activeTab === "set"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Preset (.set)
            </button>
            <button
              type="button"
              onClick={() => {
                setIsEditingCode(false);
                setActiveTab("install");
              }}
              className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap ${
                activeTab === "install"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Install Guide
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-xs text-slate-500">
            <span className="font-mono tabular-nums inline-flex items-center gap-1">
              <FileCode2 className="w-3.5 h-3.5" />
              {isEditingCode ? draftCode.split("\n").length : lineCount} lines
            </span>
            {canEditActiveCode && !isEditingCode && (
              <button
                type="button"
                onClick={() => {
                  setDraftCode(displayedCode);
                  setIsEditingCode(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold text-[#2572B8] bg-white border border-[#2572B8]/30 hover:bg-blue-50 rounded transition-colors whitespace-nowrap"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Edit Code</span>
              </button>
            )}
            {canEditActiveCode && isEditingCode && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onUpdateCode(activeTab, draftCode);
                    setIsEditingCode(false);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold text-white bg-[#45A852] hover:bg-[#388E43] rounded transition-colors whitespace-nowrap"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save Code</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditingCode(false)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded transition-colors whitespace-nowrap"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Cancel</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded transition-colors whitespace-nowrap"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#45A852]" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Code</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleDownloadCurrent}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold text-white bg-[#4A0D6B] hover:bg-[#380754] rounded transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download File</span>
            </button>
          </div>
        </div>

        {canEditActiveCode && isEditingCode ? (
          <textarea
            value={draftCode}
            onChange={(e) => setDraftCode(e.target.value)}
            spellCheck={false}
            aria-label={`Edit ${activeTab.toUpperCase()} source code`}
            className="w-full min-h-[420px] max-h-[640px] bg-[#0F172A] text-slate-100 p-3.5 sm:p-5 text-[11.5px] sm:text-[12.5px] leading-relaxed font-mono focus:outline-none focus:ring-2 focus:ring-inset focus:ring-[#2572B8] code-scrollbar resize-y"
          />
        ) : (
          <pre className="bg-[#0F172A] text-slate-100 p-3.5 sm:p-5 text-[11.5px] sm:text-[12.5px] leading-relaxed font-mono overflow-x-auto max-h-[540px] overflow-y-auto code-scrollbar">
            <code>{displayedCode}</code>
          </pre>
        )}
      </section>

      {/* Follow-Up AI Refinement */}
      <section className="bg-white border border-slate-200/90 rounded-lg p-4 sm:p-5 space-y-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Modify This Bot</h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Ask for changes to the generated Expert Advisor code—for example: &ldquo;Add a
            break-even move after 1.5R&rdquo;, &ldquo;Add an H4 EMA 200 trend filter&rdquo;, or
            &ldquo;Restrict trading to 08:00–17:00 server time&rdquo;.
          </p>
        </div>

        {refineError && (
          <div
            role="alert"
            className="bg-red-50 border border-red-200 text-red-800 rounded-md px-3.5 py-2.5 text-xs"
          >
            {refineError}
          </div>
        )}

        <form onSubmit={handleRefineSubmit} className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={instruction}
            onChange={(e) => setInstruction(e.target.value)}
            placeholder="Describe the change you want to apply..."
            disabled={isRefining}
            className="flex-1 h-10 px-3.5 text-sm bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#4A0D6B]/25 focus:border-[#4A0D6B]"
          />
          <button
            type="submit"
            disabled={isRefining || !instruction.trim()}
            className="inline-flex items-center justify-center gap-2 px-5 h-10 text-sm font-semibold text-white bg-[#4A0D6B] hover:bg-[#380754] disabled:opacity-60 disabled:cursor-not-allowed rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            {isRefining ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Updating Code...</span>
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                <span>Update Bot</span>
              </>
            )}
          </button>
        </form>
      </section>
    </div>
  );
}
