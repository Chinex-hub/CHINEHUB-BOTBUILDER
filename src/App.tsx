import { useEffect, useState } from "react";
import { Loader2, Menu } from "lucide-react";
import { BotBuilderView } from "./components/BotBuilderView";
import { BotResultView } from "./components/BotResultView";
import { HomeView } from "./components/HomeView";
import { IdeaBuilderView } from "./components/IdeaBuilderView";
import { ManualView } from "./components/ManualView";
import { MyBotsView } from "./components/MyBotsView";
import { Sidebar } from "./components/Sidebar";
import { SupportView } from "./components/SupportView";
import { AuthProvider, useAuth } from "./features/cloud/AuthContext";
import { CloudAuthView } from "./features/cloud/CloudAuthView";
import { CloudDashboardView } from "./features/cloud/CloudDashboardView";
import { DEFAULT_BOT_CONFIG, getIndicatorDef } from "./data/indicators";
import type {
  AppView,
  BotConfig,
  GeneratedBotResult,
  IndicatorId,
  PlatformTarget,
  SavedBotRecord,
  SignalRule,
  StrategyType,
  TimeFrame,
} from "./types/bot";
import type { CloudSectionId } from "./types/cloud";
import { loadSavedBots, persistSavedBots, sanitizeFileName } from "./utils/storage";

interface RawParsedSignal {
  indicatorId: IndicatorId;
  timeframe: TimeFrame;
  rule: string;
  parameters: string;
}

function mapParsedSignals(
  list: RawParsedSignal[] | undefined,
  kind: "entry" | "trend" | "exit"
): SignalRule[] {
  if (!Array.isArray(list)) return [];
  return list.map((item, idx) => {
    const def = getIndicatorDef(item.indicatorId);
    return {
      id: `${kind}-${Date.now()}-${idx}`,
      indicatorId: def.id,
      indicatorName: def.name,
      timeframe: item.timeframe || "CURRENT",
      rule: item.rule || def.entryRules[0],
      parameters: item.parameters || def.defaultParams,
    };
  });
}

interface CloudRouteGateProps {
  savedBots: SavedBotRecord[];
  activeSection: "all" | CloudSectionId;
  onChangeSection: (section: "all" | CloudSectionId) => void;
  onNavigateApp: (view: AppView) => void;
}

function CloudRouteGate({
  savedBots,
  activeSection,
  onChangeSection,
  onNavigateApp,
}: CloudRouteGateProps) {
  const { user, authReady } = useAuth();

  if (!authReady) {
    return (
      <div className="bg-white border border-slate-200/90 rounded-lg p-8 flex items-center justify-center gap-3 text-sm text-slate-600 max-w-[540px]">
        <Loader2 className="w-5 h-5 animate-spin text-[#4A0D6B]" />
        <span>Checking your CHINEX CLOUD session...</span>
      </div>
    );
  }

  if (!user) {
    return <CloudAuthView onNavigateApp={onNavigateApp} />;
  }

  return (
    <CloudDashboardView
      savedBots={savedBots}
      activeSection={activeSection}
      onChangeSection={onChangeSection}
      onNavigateApp={onNavigateApp}
    />
  );
}

export default function App() {
  const [activeView, setActiveView] = useState<AppView>("home");
  const [activeManualId, setActiveManualId] = useState<string>("what-is");
  const [activeCloudSection, setActiveCloudSection] = useState<"all" | CloudSectionId>("all");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [config, setConfig] = useState<BotConfig>(DEFAULT_BOT_CONFIG);
  const [ideaText, setIdeaText] = useState("");
  const [ideaBotName, setIdeaBotName] = useState("");
  const [ideaPlatform, setIdeaPlatform] = useState<PlatformTarget>("both");

  const [savedBots, setSavedBots] = useState<SavedBotRecord[]>(() => loadSavedBots());
  const [activeBotId, setActiveBotId] = useState<string | null>(null);
  const [editingBotId, setEditingBotId] = useState<string | null>(null);

  const [isGenerating, setIsGenerating] = useState(false);
  const [generationStatus, setGenerationStatus] = useState<string>("");
  const [isParsing, setIsParsing] = useState(false);
  const [isRefining, setIsRefining] = useState(false);
  const [builderError, setBuilderError] = useState<string | null>(null);
  const [ideaError, setIdeaError] = useState<string | null>(null);
  const [refineError, setRefineError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    persistSavedBots(savedBots);
  }, [savedBots]);

  function showNotice(msg: string) {
    setNotice(msg);
    setTimeout(() => setNotice((prev) => (prev === msg ? null : prev)), 4000);
  }

  function handleNavigate(view: AppView, subId?: string) {
    setBuilderError(null);
    setIdeaError(null);
    setRefineError(null);
    if (view === "manual" && subId) setActiveManualId(subId);
    if (view === "cloud") {
      setActiveCloudSection((subId as "all" | CloudSectionId) || "all");
    }
    setActiveView(view);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleUseStrategyPreset(strategy: StrategyType) {
    setConfig((prev) => ({
      ...prev,
      strategyType: strategy,
      maxOrders: strategy === "basic" ? 1 : Math.max(prev.maxOrders, 5),
    }));
    handleNavigate("builder");
    showNotice("Strategy loaded into Step 1 of the Visual Builder.");
  }

  function saveGeneratedBot(
    result: GeneratedBotResult,
    sourceMode: "visual" | "idea",
    platform: PlatformTarget,
    strategyType: StrategyType,
    snapshotConfig?: BotConfig,
    promptText?: string,
    saveAsNew = false
  ) {
    const now = new Date().toISOString();
    const safeName = sanitizeFileName(result.botName || snapshotConfig?.botName || ideaBotName);
    const updateExistingId = !saveAsNew ? editingBotId : null;

    if (updateExistingId && savedBots.some((b) => b.id === updateExistingId)) {
      setSavedBots((prev) =>
        prev.map((item) =>
          item.id === updateExistingId
            ? {
                ...item,
                name: safeName,
                platform,
                strategyType,
                sourceMode,
                ideaPrompt: promptText,
                config: snapshotConfig,
                result: {
                  ...result,
                  botName: safeName,
                },
                updatedAt: now,
              }
            : item
        )
      );
      setActiveBotId(updateExistingId);
      setEditingBotId(null);
      setActiveView("bot-result");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return true;
    }

    const record: SavedBotRecord = {
      id: `bot-${Date.now()}`,
      name: safeName,
      platform,
      strategyType,
      sourceMode,
      ideaPrompt: promptText,
      config: snapshotConfig,
      result: {
        ...result,
        botName: safeName,
      },
      createdAt: now,
      updatedAt: now,
    };
    setSavedBots((prev) => [record, ...prev]);
    setActiveBotId(record.id);
    setEditingBotId(null);
    setActiveView("bot-result");
    window.scrollTo({ top: 0, behavior: "smooth" });
    return false;
  }

  async function readApiJson(response: Response) {
    const contentType = response.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      return response.json();
    }
    const text = (await response.text()).trim();
    if (response.status === 504 || /FUNCTION_INVOCATION_TIMEOUT/i.test(text)) {
      throw new Error(
        "The server timed out while generating your bot (504). Please try again—or select MT5 or MT4 individually for faster generation."
      );
    }
    throw new Error(
      text
        ? `Server error (${response.status}): ${text.slice(0, 180)}`
        : `Server returned an empty response (${response.status}).`
    );
  }

  async function readBotGenerationStream(
    response: Response,
    onStatus: (msg: string) => void
  ): Promise<GeneratedBotResult> {
    const contentType = response.headers.get("content-type") || "";
    if (!contentType.includes("application/x-ndjson") || !response.body) {
      const data = await readApiJson(response);
      if (!response.ok) {
        throw new Error(data?.error || "Failed to generate bot code.");
      }
      return data as GeneratedBotResult;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let finalResult: GeneratedBotResult | null = null;

    while (true) {
      const { value, done } = await reader.read();
      if (value) {
        buffer += decoder.decode(value, { stream: true });
      }
      const lines = buffer.split("\n");
      buffer = done ? "" : (lines.pop() ?? "");

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line) continue;
        let event: { type?: string; message?: string; error?: string; data?: GeneratedBotResult };
        try {
          event = JSON.parse(line);
        } catch {
          continue;
        }
        if (event.type === "status" || event.type === "progress") {
          if (event.message) onStatus(event.message);
        } else if (event.type === "error") {
          throw new Error(event.error || "Failed to generate bot code.");
        } else if (event.type === "result" && event.data) {
          finalResult = event.data;
        }
      }

      if (done) break;
    }

    if (!finalResult) {
      throw new Error(
        "The server closed the stream before finishing your bot. Please try again—or select MT5 or MT4 individually."
      );
    }
    return finalResult;
  }

  async function handleGenerateFromBuilder(saveAsNew = false) {
    const isBuiltinStrategy =
      config.strategyType === "scalping-m1" ||
      config.strategyType === "trendline-micro-scalping";

    if (!isBuiltinStrategy && config.entrySignals.length === 0 && !config.customIdeaNotes.trim()) {
      setBuilderError(
        "Please add at least one Entry Signal in Step 3 or describe your logic in Extra Custom Idea Notes."
      );
      return;
    }

    setBuilderError(null);
    setGenerationStatus("Connecting to builder...");
    setIsGenerating(true);
    try {
      const response = await fetch("/api/bots/generate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/x-ndjson, application/json",
        },
        body: JSON.stringify({
          stream: true,
          mode: "visual",
          platform: config.platform,
          botName: config.botName,
          config,
          idea: config.customIdeaNotes,
        }),
      });
      const result = await readBotGenerationStream(response, setGenerationStatus);
      const updatedExisting = saveGeneratedBot(
        result,
        "visual",
        config.platform,
        config.strategyType,
        config,
        config.customIdeaNotes || undefined,
        saveAsNew
      );
      showNotice(
        updatedExisting
          ? "Saved changes and rebuilt your bot."
          : saveAsNew
            ? "Saved as a new copy in My Bots."
            : "Bot generated and saved to My Bots."
      );
    } catch (err) {
      setBuilderError(err instanceof Error ? err.message : "Could not generate bot code.");
    } finally {
      setIsGenerating(false);
      setGenerationStatus("");
    }
  }

  async function handleGenerateFromIdea(saveAsNew = false) {
    if (!ideaText.trim()) {
      setIdeaError("Please describe your trading bot idea first.");
      return;
    }

    setIdeaError(null);
    setGenerationStatus("Connecting to builder...");
    setIsGenerating(true);
    try {
      const response = await fetch("/api/bots/generate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/x-ndjson, application/json",
        },
        body: JSON.stringify({
          stream: true,
          mode: "idea",
          platform: ideaPlatform,
          botName: ideaBotName,
          idea: ideaText,
        }),
      });
      const result = await readBotGenerationStream(response, setGenerationStatus);
      const updatedExisting = saveGeneratedBot(
        result,
        "idea",
        ideaPlatform,
        "basic",
        undefined,
        ideaText,
        saveAsNew
      );
      showNotice(
        updatedExisting
          ? "Saved changes and rebuilt your bot from the updated idea."
          : saveAsNew
            ? "Saved as a new copy in My Bots."
            : "Bot generated from your idea and saved to My Bots."
      );
    } catch (err) {
      setIdeaError(err instanceof Error ? err.message : "Could not generate bot code.");
    } finally {
      setIsGenerating(false);
      setGenerationStatus("");
    }
  }

  async function handleAutoFillBuilder() {
    if (!ideaText.trim()) {
      setIdeaError("Please describe your trading bot idea first.");
      return;
    }

    setIdeaError(null);
    setIsParsing(true);
    try {
      const response = await fetch("/api/bots/parse-idea", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idea: ideaText }),
      });
      const data = await readApiJson(response);
      if (!response.ok) {
        throw new Error(data?.error || "Could not parse your trading idea.");
      }

      const nextConfig: BotConfig = {
        ...DEFAULT_BOT_CONFIG,
        botName: sanitizeFileName(ideaBotName || data.suggestedName || "AI_Trading_Bot"),
        symbolHint: data.symbolHint || "",
        platform: data.platform || ideaPlatform,
        strategyType: data.strategyType || "basic",
        lotMode: data.lotMode || "risk-percent",
        lotValue: Number(data.lotValue) || 1.0,
        maxOrders: Math.max(1, Number(data.maxOrders) || 1),
        stopLossType: data.stopLossType || "atr",
        stopLossParam: data.stopLossParam || "",
        stopLossValue: Number(data.stopLossValue) || 1.5,
        takeProfitType: data.takeProfitType || "rr-ratio",
        takeProfitParam: data.takeProfitParam || "",
        takeProfitValue: Number(data.takeProfitValue) || 2.0,
        trailingType: data.trailingType || "none",
        trailingValue: Number(data.trailingValue) || 20,
        basketProfitEnabled: Boolean(data.basketProfitEnabled),
        basketProfitTargetType: data.basketProfitTargetType === "percent" ? "percent" : "usd",
        basketProfitTarget:
          Number(data.basketProfitTarget) > 0
            ? Number(data.basketProfitTarget)
            : DEFAULT_BOT_CONFIG.basketProfitTarget,
        basketCloseAll:
          typeof data.basketCloseAll === "boolean"
            ? data.basketCloseAll
            : DEFAULT_BOT_CONFIG.basketCloseAll,
        basketCloseOnOppositeMomentum: Boolean(data.basketCloseOnOppositeMomentum),
        basketCooldownSeconds:
          typeof data.basketCooldownSeconds === "number" &&
          Number.isFinite(data.basketCooldownSeconds)
            ? Math.max(0, Math.round(data.basketCooldownSeconds))
            : DEFAULT_BOT_CONFIG.basketCooldownSeconds,
        authorizedOrders: data.authorizedOrders || "all",
        closeOnTrendChange: Boolean(data.closeOnTrendChange),
        tradingMode: data.tradingMode || "automatic",
        startHour: data.startHour || "",
        endHour: data.endHour || "",
        startDay: data.startDay || "",
        endDay: data.endDay || "",
        entrySignals: mapParsedSignals(data.entrySignals, "entry"),
        trendFilters: mapParsedSignals(data.trendFilters, "trend"),
        exitSignals: mapParsedSignals(data.exitSignals, "exit"),
        customIdeaNotes: ideaText.trim(),
      };

      setConfig(nextConfig);
      setActiveView("builder");
      window.scrollTo({ top: 0, behavior: "smooth" });
      showNotice(
        data.explanation || "Idea mapped into Steps 1–4. Review your rules and click Build the Bot."
      );
    } catch (err) {
      setIdeaError(err instanceof Error ? err.message : "Could not map your idea.");
    } finally {
      setIsParsing(false);
    }
  }

  async function handleRefineActiveBot(instruction: string) {
    const activeBot = savedBots.find((b) => b.id === activeBotId);
    if (!activeBot) return;

    setRefineError(null);
    setIsRefining(true);
    try {
      const response = await fetch("/api/bots/refine", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          botName: activeBot.name,
          platform: activeBot.platform,
          mq5Code: activeBot.result.mq5Code,
          mq4Code: activeBot.result.mq4Code,
          instruction,
        }),
      });
      const data = await readApiJson(response);
      if (!response.ok) {
        throw new Error(data?.error || "Could not update bot code.");
      }

      const updated: SavedBotRecord = {
        ...activeBot,
        result: {
          ...(data as GeneratedBotResult),
          botName: activeBot.result.botName,
        },
        updatedAt: new Date().toISOString(),
      };
      setSavedBots((prev) => prev.map((item) => (item.id === activeBot.id ? updated : item)));
      showNotice("Bot code updated with your changes.");
    } catch (err) {
      setRefineError(err instanceof Error ? err.message : "Failed to refine bot code.");
    } finally {
      setIsRefining(false);
    }
  }

  function handleEditSavedBot(bot: SavedBotRecord) {
    setEditingBotId(bot.id);
    if (bot.config) {
      setConfig({
        ...DEFAULT_BOT_CONFIG,
        ...bot.config,
        basketProfitEnabled: Boolean(bot.config.basketProfitEnabled),
        basketProfitTargetType:
          bot.config.basketProfitTargetType === "percent" ? "percent" : "usd",
        basketProfitTarget:
          Number(bot.config.basketProfitTarget) > 0
            ? Number(bot.config.basketProfitTarget)
            : DEFAULT_BOT_CONFIG.basketProfitTarget,
        basketCloseAll:
          typeof bot.config.basketCloseAll === "boolean"
            ? bot.config.basketCloseAll
            : DEFAULT_BOT_CONFIG.basketCloseAll,
        basketCloseOnOppositeMomentum: Boolean(bot.config.basketCloseOnOppositeMomentum),
        basketCooldownSeconds:
          typeof bot.config.basketCooldownSeconds === "number" &&
          Number.isFinite(bot.config.basketCooldownSeconds)
            ? Math.max(0, Math.round(bot.config.basketCooldownSeconds))
            : DEFAULT_BOT_CONFIG.basketCooldownSeconds,
      });
      handleNavigate("builder");
      showNotice(`Editing "${sanitizeFileName(bot.result.botName || bot.name)}" in the builder.`);
      return;
    }
    setIdeaText(bot.ideaPrompt || "");
    setIdeaBotName(sanitizeFileName(bot.result.botName || bot.name));
    setIdeaPlatform(bot.platform);
    handleNavigate("idea");
    showNotice(`Editing "${sanitizeFileName(bot.result.botName || bot.name)}" in AI Idea mode.`);
  }

  function handleCancelEditing() {
    setEditingBotId(null);
    showNotice("Exited edit mode. New builds will create a fresh bot.");
  }

  function handleRenameBot(id: string, rawName: string) {
    const clean = sanitizeFileName(rawName);
    if (!clean) return;
    const now = new Date().toISOString();
    setSavedBots((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              name: clean,
              config: item.config ? { ...item.config, botName: clean } : item.config,
              result: { ...item.result, botName: clean },
              updatedAt: now,
            }
          : item
      )
    );
    showNotice(`Bot renamed to "${clean}".`);
  }

  function handleUpdateBotCode(id: string, platformTab: "mq5" | "mq4", code: string) {
    const now = new Date().toISOString();
    setSavedBots((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              result:
                platformTab === "mq5"
                  ? { ...item.result, mq5Code: code }
                  : { ...item.result, mq4Code: code },
              updatedAt: now,
            }
          : item
      )
    );
    showNotice(`Saved changes to .${platformTab} source code.`);
  }

  function handleDeleteSavedBot(id: string) {
    setSavedBots((prev) => prev.filter((item) => item.id !== id));
    if (editingBotId === id) {
      setEditingBotId(null);
    }
    if (activeBotId === id) {
      setActiveBotId(null);
      if (activeView === "bot-result") {
        setActiveView("my-bots");
      }
    }
  }

  const activeBot = savedBots.find((b) => b.id === activeBotId) ?? null;

  return (
    <AuthProvider>
      <div className="min-h-screen flex flex-col bg-[#F4F6F9]">
      {/* Top Bar — Deep Plum Accent Matching Reference Screenshot */}
      <header className="sticky top-0 z-30 h-16 bg-[#4A0D6B] text-white shadow-sm">
        <div className="max-w-[1440px] mx-auto h-full px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4 lg:gap-8">
          {/* Zone 1: Brand wordmark + Mobile Menu Toggle */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-1.5 -ml-1 text-white/90 hover:text-white hover:bg-white/10 rounded-md shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => handleNavigate("home")}
              className="flex items-center gap-2.5 text-white whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded"
            >
              <svg
                viewBox="0 0 28 28"
                className="w-6 h-6 shrink-0"
                fill="none"
                aria-hidden="true"
              >
                <circle cx="14" cy="14" r="3.2" fill="#FFFFFF" />
                <circle cx="6" cy="7" r="2.2" fill="#FFFFFF" />
                <circle cx="22" cy="7" r="2.2" fill="#FFFFFF" />
                <circle cx="6" cy="21" r="2.2" fill="#FFFFFF" />
                <circle cx="22" cy="21" r="2.2" fill="#FFFFFF" />
                <line x1="8" y1="8.5" x2="11.8" y2="12" stroke="#FFFFFF" strokeWidth="1.6" />
                <line x1="20" y1="8.5" x2="16.2" y2="12" stroke="#FFFFFF" strokeWidth="1.6" />
                <line x1="8" y1="19.5" x2="11.8" y2="16" stroke="#FFFFFF" strokeWidth="1.6" />
                <line x1="20" y1="19.5" x2="16.2" y2="16" stroke="#FFFFFF" strokeWidth="1.6" />
              </svg>
              <span className="font-display text-base sm:text-lg font-bold tracking-tight whitespace-nowrap shrink-0">
                CHINEXHUB
              </span>
            </button>
          </div>

          {/* Zone 2: Clean Single-Line Nav Links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-white/90">
            <button
              type="button"
              onClick={() => handleNavigate("home")}
              className={`hover:text-white underline-offset-4 hover:underline transition-colors whitespace-nowrap shrink-0 ${
                activeView === "home" ? "text-white underline" : ""
              }`}
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => handleNavigate("builder")}
              className={`hover:text-white underline-offset-4 hover:underline transition-colors whitespace-nowrap shrink-0 ${
                activeView === "builder" ? "text-white underline" : ""
              }`}
            >
              Indicator Builder
            </button>
            <button
              type="button"
              onClick={() => handleNavigate("idea")}
              className={`hover:text-white underline-offset-4 hover:underline transition-colors whitespace-nowrap shrink-0 ${
                activeView === "idea" ? "text-white underline" : ""
              }`}
            >
              AI Idea
            </button>
            <button
              type="button"
              onClick={() => handleNavigate("my-bots")}
              className={`hover:text-white underline-offset-4 hover:underline transition-colors whitespace-nowrap shrink-0 ${
                activeView === "my-bots" || activeView === "bot-result"
                  ? "text-white underline"
                  : ""
              }`}
            >
              My Bots
            </button>
            <button
              type="button"
              onClick={() => handleNavigate("manual", "how-to-install")}
              className={`hover:text-white underline-offset-4 hover:underline transition-colors whitespace-nowrap shrink-0 ${
                activeView === "manual" ? "text-white underline" : ""
              }`}
            >
              Install Guide
            </button>
          </nav>

          {/* Zone 3: Single Gold-Bordered Primary CTA matching reference header */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => {
                setEditingBotId(null);
                handleNavigate("builder");
              }}
              className="px-2.5 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm font-semibold text-[#FACC15] border border-[#EAB308] hover:bg-[#EAB308] hover:text-[#2E0644] rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              Create New Bot
            </button>
          </div>
        </div>
      </header>

      {/* Notice Banner */}
      {notice && (
        <div className="bg-[#45A852] text-white text-xs sm:text-sm font-medium px-4 py-2 text-center">
          {notice}
        </div>
      )}

      {/* Main Content Layout */}
      <div className="flex-1 max-w-[1440px] w-full mx-auto px-3 sm:px-6 py-4 sm:py-6 flex items-start gap-6">
        <Sidebar
          activeView={activeView}
          activeManualId={activeManualId}
          activeCloudSection={activeCloudSection}
          savedBotsCount={savedBots.length}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
          onNavigate={handleNavigate}
        />

        <main className="flex-1 min-w-0">
          {activeView === "home" && <HomeView onNavigate={handleNavigate} />}

          {activeView === "builder" && (
            <BotBuilderView
              config={config}
              isGenerating={isGenerating}
              statusText={generationStatus}
              error={builderError}
              editingBotName={
                editingBotId
                  ? sanitizeFileName(
                      savedBots.find((b) => b.id === editingBotId)?.result.botName ||
                        savedBots.find((b) => b.id === editingBotId)?.name ||
                        ""
                    ) || null
                  : null
              }
              onChange={setConfig}
              onReset={() => {
                setEditingBotId(null);
                setConfig(DEFAULT_BOT_CONFIG);
              }}
              onCancelEditing={handleCancelEditing}
              onGenerate={() => handleGenerateFromBuilder(false)}
              onSaveAsNew={() => handleGenerateFromBuilder(true)}
              onSwitchToIdea={() => handleNavigate("idea")}
            />
          )}

          {activeView === "idea" && (
            <IdeaBuilderView
              ideaText={ideaText}
              botName={ideaBotName}
              platform={ideaPlatform}
              isGenerating={isGenerating}
              statusText={generationStatus}
              isParsing={isParsing}
              error={ideaError}
              editingBotName={
                editingBotId
                  ? sanitizeFileName(
                      savedBots.find((b) => b.id === editingBotId)?.result.botName ||
                        savedBots.find((b) => b.id === editingBotId)?.name ||
                        ""
                    ) || null
                  : null
              }
              onIdeaChange={setIdeaText}
              onBotNameChange={setIdeaBotName}
              onPlatformChange={setIdeaPlatform}
              onCancelEditing={handleCancelEditing}
              onGenerateFromIdea={() => handleGenerateFromIdea(false)}
              onSaveAsNew={() => handleGenerateFromIdea(true)}
              onAutoFillBuilder={handleAutoFillBuilder}
            />
          )}

          {activeView === "my-bots" && (
            <MyBotsView
              bots={savedBots}
              onOpenBot={(bot) => {
                setActiveBotId(bot.id);
                handleNavigate("bot-result");
              }}
              onEditBot={handleEditSavedBot}
              onDeleteBot={handleDeleteSavedBot}
              onNavigate={(view) => {
                if (view === "builder" || view === "idea") setEditingBotId(null);
                handleNavigate(view);
              }}
            />
          )}

          {activeView === "bot-result" && activeBot && (
            <BotResultView
              bot={activeBot}
              isRefining={isRefining}
              refineError={refineError}
              onRefine={handleRefineActiveBot}
              onRename={(newName) => handleRenameBot(activeBot.id, newName)}
              onUpdateCode={(tab, code) => handleUpdateBotCode(activeBot.id, tab, code)}
              onEditInBuilder={handleEditSavedBot}
              onBackToList={() => handleNavigate("my-bots")}
            />
          )}

          {activeView === "bot-result" && !activeBot && (
            <MyBotsView
              bots={savedBots}
              onOpenBot={(bot) => {
                setActiveBotId(bot.id);
                handleNavigate("bot-result");
              }}
              onEditBot={handleEditSavedBot}
              onDeleteBot={handleDeleteSavedBot}
              onNavigate={handleNavigate}
            />
          )}

          {activeView === "manual" && (
            <ManualView
              articleId={activeManualId}
              onSelectArticle={(id) => {
                setActiveManualId(id);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              onUseStrategyPreset={handleUseStrategyPreset}
            />
          )}

          {activeView === "support" && <SupportView />}

          {activeView === "cloud" && (
            <CloudRouteGate
              savedBots={savedBots}
              activeSection={activeCloudSection}
              onChangeSection={(sec) => {
                setActiveCloudSection(sec);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              onNavigateApp={(view) => handleNavigate(view)}
            />
          )}
        </main>
      </div>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 bg-white mt-auto">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 text-center sm:text-left">
          <span>CHINEXHUB · MetaTrader 5 (.mq5) & MetaTrader 4 (.mq4) Expert Advisor Builder</span>
          <span>Always test generated bots in Strategy Tester and on a demo account before live trading.</span>
        </div>
      </footer>
      </div>
    </AuthProvider>
  );
}
