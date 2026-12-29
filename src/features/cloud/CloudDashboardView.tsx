import { useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Cloud,
  Info,
  Loader2,
  LogOut,
  Mail,
  RefreshCw,
  UserCircle2,
} from "lucide-react";
import { strategyLabel } from "../../data/indicators";
import type { AppView, SavedBotRecord } from "../../types/bot";
import type {
  CloudAccountProfile,
  CloudActivityEvent,
  CloudBotItem,
  CloudConnectionStatus,
  CloudDeploymentStatus,
  CloudSectionId,
  CloudTerminalSlot,
  CloudTradingConfig,
} from "../../types/cloud";
import { sanitizeFileName } from "../../utils/storage";
import { CloudBotsSection } from "./CloudBotsSection";
import { CloudConfigSection } from "./CloudConfigSection";
import { CloudConnectSection } from "./CloudConnectSection";
import {
  CLOUD_SECTIONS,
  DEFAULT_CLOUD_CONFIG,
  DEMO_TEMPLATE_BOTS,
} from "./cloudConstants";
import { CloudControlsSection } from "./CloudControlsSection";
import { CloudMonitorSection } from "./CloudMonitorSection";
import { CloudOverviewSection } from "./CloudOverviewSection";
import { useAuth } from "./AuthContext";
import { CloudTerminalsSection } from "./CloudTerminalsSection";

interface CloudDashboardViewProps {
  savedBots: SavedBotRecord[];
  activeSection: "all" | CloudSectionId;
  onChangeSection: (section: "all" | CloudSectionId) => void;
  onNavigateApp: (view: AppView) => void;
}

export function CloudDashboardView({
  savedBots,
  activeSection,
  onChangeSection,
  onNavigateApp,
}: CloudDashboardViewProps) {
  const {
    user,
    emailVerified,
    profile,
    profileLoading,
    profileError,
    logout,
    resendVerificationEmail,
    refreshAuthAndProfile,
  } = useAuth();

  const [authActionBusy, setAuthActionBusy] = useState<"verify" | "refresh" | "logout" | null>(null);
  const [authActionMessage, setAuthActionMessage] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);

  const [account, setAccount] = useState<CloudAccountProfile | null>(null);
  const [connectionStatus, setConnectionStatus] =
    useState<CloudConnectionStatus>("not-connected");
  const [deploymentStatus, setDeploymentStatus] =
    useState<CloudDeploymentStatus>("idle");
  const [config, setConfig] = useState<CloudTradingConfig>(DEFAULT_CLOUD_CONFIG);
  const [lastHeartbeat, setLastHeartbeat] = useState<string | null>(null);
  const [activityLog, setActivityLog] = useState<CloudActivityEvent[]>([]);

  async function handleResendVerification() {
    setAuthActionBusy("verify");
    setAuthActionMessage(null);
    try {
      await resendVerificationEmail();
      setAuthActionMessage({
        tone: "success",
        text: "Verification email sent. Check your inbox and click Refresh Status after confirming.",
      });
    } catch (err) {
      setAuthActionMessage({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not send verification email.",
      });
    } finally {
      setAuthActionBusy(null);
    }
  }

  async function handleRefreshAccount() {
    setAuthActionBusy("refresh");
    setAuthActionMessage(null);
    try {
      await refreshAuthAndProfile();
      setAuthActionMessage({
        tone: "success",
        text: "Account status refreshed.",
      });
    } catch (err) {
      setAuthActionMessage({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not refresh account status.",
      });
    } finally {
      setAuthActionBusy(null);
    }
  }

  async function handleSignOut() {
    setAuthActionBusy("logout");
    setAuthActionMessage(null);
    try {
      await logout();
    } catch (err) {
      setAuthActionMessage({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not sign out right now.",
      });
      setAuthActionBusy(null);
    }
  }

  function appendEvent(
    action: string,
    detail: string,
    tone: CloudActivityEvent["tone"] = "neutral"
  ) {
    setActivityLog((prev) =>
      [
        {
          id: `ev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp: new Date().toISOString(),
          action,
          detail,
          tone,
        },
        ...prev,
      ].slice(0, 20)
    );
  }

  // Derive Cloud bot list read-only from existing savedBots + demo templates
  const cloudBots: CloudBotItem[] = useMemo(() => {
    const savedItems: CloudBotItem[] = savedBots.map((bot) => {
      const symbol = bot.config?.symbolHint?.trim().toUpperCase();
      return {
        id: bot.id,
        name: sanitizeFileName(bot.result.botName || bot.name),
        source: "saved-local",
        platform: bot.platform,
        strategyLabel: strategyLabel(bot.strategyType),
        supportedInstruments: symbol ? [symbol, "EURUSD", "XAUUSD"].filter((v, i, a) => a.indexOf(v) === i) : ["EURUSD", "XAUUSD"],
        supportedTimeframes: ["M5", "M15", "M30", "H1"],
        deploymentStatus: config.botId === bot.id ? deploymentStatus : "idle",
      };
    });

    const templateItems: CloudBotItem[] = DEMO_TEMPLATE_BOTS.map((tpl) => ({
      ...tpl,
      deploymentStatus: config.botId === tpl.id ? deploymentStatus : "idle",
    }));

    return [...savedItems, ...templateItems];
  }, [savedBots, config.botId, deploymentStatus]);

  const activeBot = cloudBots.find((b) => b.id === config.botId) ?? null;

  const terminals: CloudTerminalSlot[] = useMemo(
    () => [
      {
        id: "CXH-MT5-DEMO-01",
        regionLabel: "Demonstration Slot · Pending Cloud Infrastructure",
        connectionStatus,
        assignedBotName: activeBot?.name ?? null,
        lastHeartbeat,
        deploymentStatus,
      },
    ],
    [connectionStatus, activeBot, lastHeartbeat, deploymentStatus]
  );

  function handleSaveAccount(profile: CloudAccountProfile) {
    setAccount(profile);
    setConnectionStatus("demo-linked");
    appendEvent(
      "Demo profile linked",
      `${profile.brokerName} · #${profile.accountNumber} (${profile.brokerServer}, ${profile.accountType.toUpperCase()})`,
      "info"
    );
  }

  function handleDisconnectAccount() {
    setAccount(null);
    setConnectionStatus("disconnected");
    appendEvent(
      "Demo profile disconnected",
      "Cleared temporary MT5 profile from session memory.",
      "warning"
    );
  }

  function handleConfigureBotFromList(botId: string) {
    setConfig((prev) => ({ ...prev, botId }));
    if (deploymentStatus === "idle") {
      setDeploymentStatus("configured");
    }
    const target = cloudBots.find((b) => b.id === botId);
    appendEvent(
      "Bot selected",
      `Loaded ${target?.name ?? botId} into Trading Configuration.`,
      "neutral"
    );
    onChangeSection("config");
  }

  function handleApplyConfig(next: CloudTradingConfig) {
    setConfig(next);
    if (deploymentStatus !== "emergency-stopped" && deploymentStatus !== "demo-running") {
      setDeploymentStatus("configured");
    }
    setLastHeartbeat(new Date().toISOString());
    const target = cloudBots.find((b) => b.id === next.botId);
    appendEvent(
      "Configuration applied (Demo)",
      `${target?.name ?? "Bot"} · ${next.instrument} ${next.timeframe} · Risk ${next.riskPercent.toFixed(1)}% · Max DD ${next.maxDailyDrawdown.toFixed(1)}%`,
      "info"
    );
  }

  function handleRefreshDemoHeartbeat(terminalId: string) {
    setLastHeartbeat(new Date().toISOString());
    appendEvent(
      "Demo check recorded",
      `Updated local demonstration timestamp for ${terminalId}.`,
      "neutral"
    );
  }

  function handleStartDemo() {
    if (!activeBot || deploymentStatus === "emergency-stopped") return;
    setDeploymentStatus("demo-running");
    setLastHeartbeat(new Date().toISOString());
    appendEvent(
      "Start Bot (Demo)",
      `Marked ${activeBot.name} as running in demonstration mode only (no live orders).`,
      "info"
    );
  }

  function handleStopDemo() {
    setDeploymentStatus("stopped");
    setLastHeartbeat(new Date().toISOString());
    appendEvent(
      "Stop Bot (Demo)",
      `Stopped ${activeBot?.name ?? "assigned bot"} in demonstration mode.`,
      "warning"
    );
  }

  function handleEmergencyStopDemo() {
    setDeploymentStatus("emergency-stopped");
    setLastHeartbeat(new Date().toISOString());
    appendEvent(
      "Emergency Stop (Demo)",
      "Halted all simulated automation controls in this session.",
      "danger"
    );
  }

  function handleResetEmergencyDemo() {
    setDeploymentStatus(config.botId ? "configured" : "idle");
    appendEvent(
      "Demo lock cleared",
      "Reset emergency stop lock so demonstration controls can be tested again.",
      "neutral"
    );
  }

  const show = (id: CloudSectionId) => activeSection === "all" || activeSection === id;

  return (
    <div className="space-y-5 max-w-[1080px]">
      {/* Header */}
      <div className="space-y-2">
        <div className="flex items-center gap-2.5">
          <Cloud className="w-6 h-6 text-[#4A0D6B] shrink-0" />
          <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
            CHINEX CLOUD
          </h1>
        </div>
        <p className="text-sm text-slate-600 max-w-3xl leading-relaxed">
          Preview your cloud automation workspace for managing MT5 accounts, terminal slots, risk
          parameters, and bot lifecycle controls.
        </p>

        {/* Authenticated Account Bar */}
        <div className="bg-white border border-slate-200/90 rounded-lg px-4 py-3 space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start sm:items-center gap-3 min-w-0">
              <UserCircle2 className="w-8 h-8 text-[#4A0D6B] shrink-0" />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="text-sm font-semibold text-slate-900 truncate">
                    {profile?.display_name || user?.displayName || user?.email || "Authenticated User"}
                  </span>
                  {emailVerified ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2E7D38]">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      Email Verified
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      Verification Pending
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500">
                  <span className="truncate">{profile?.email || user?.email}</span>
                  <span className="whitespace-nowrap">
                    Profile:{" "}
                    {profileLoading ? (
                      <span className="inline-flex items-center gap-1 text-slate-700">
                        <Loader2 className="w-3 h-3 animate-spin" />
                        Syncing...
                      </span>
                    ) : profile ? (
                      <span className="text-[#2E7D38] font-medium">Synced</span>
                    ) : (
                      <span className="text-amber-700 font-medium">Not Synced</span>
                    )}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {!emailVerified && (
                <button
                  type="button"
                  onClick={handleResendVerification}
                  disabled={authActionBusy !== null}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-200 hover:bg-amber-100 disabled:opacity-60 rounded-md transition-colors whitespace-nowrap"
                >
                  {authActionBusy === "verify" ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Mail className="w-3.5 h-3.5" />
                  )}
                  Resend Verification Email
                </button>
              )}
              <button
                type="button"
                onClick={handleRefreshAccount}
                disabled={authActionBusy !== null || profileLoading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-60 rounded-md transition-colors whitespace-nowrap"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${authActionBusy === "refresh" || profileLoading ? "animate-spin" : ""}`}
                />
                {profileError ? "Retry Sync" : "Refresh Status"}
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                disabled={authActionBusy !== null}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-700 bg-white border border-red-200 hover:bg-red-50 disabled:opacity-60 rounded-md transition-colors whitespace-nowrap"
              >
                {authActionBusy === "logout" ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <LogOut className="w-3.5 h-3.5" />
                )}
                Sign Out
              </button>
            </div>
          </div>

          {profileError && (
            <div
              role="alert"
              className="flex items-start gap-2 px-3 py-2 rounded-md bg-red-50 border border-red-200 text-xs text-red-800 leading-relaxed"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{profileError}</span>
            </div>
          )}

          {authActionMessage && (
            <div
              className={`px-3 py-2 rounded-md border text-xs leading-relaxed ${
                authActionMessage.tone === "success"
                  ? "bg-green-50 border-green-200 text-green-900"
                  : "bg-red-50 border-red-200 text-red-800"
              }`}
            >
              {authActionMessage.text}
            </div>
          )}
        </div>

        {/* Quiet Demonstration Notice */}
        <div className="flex items-start gap-2.5 px-4 py-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 leading-relaxed">
          <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <p>
            <strong className="font-semibold">Cloud Execution — Demonstration Only.</strong> Live
            cloud terminals, encrypted broker authentication, and real trade execution are not
            connected yet. No trading passwords are collected and no live trading data is shown.
          </p>
        </div>
      </div>

      {/* Section Filter Bar (interactive single-line buttons) */}
      <nav
        aria-label="CHINEX CLOUD sections"
        className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg max-w-full overflow-x-auto custom-scrollbar"
      >
        <button
          type="button"
          onClick={() => onChangeSection("all")}
          className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
            activeSection === "all"
              ? "bg-white text-slate-900 shadow-sm"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          All Sections
        </button>
        {CLOUD_SECTIONS.map((sec) => (
          <button
            key={sec.id}
            type="button"
            onClick={() => onChangeSection(sec.id)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeSection === sec.id
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {sec.shortLabel}
          </button>
        ))}
      </nav>

      {/* Sections A – G */}
      <div className="space-y-5">
        {show("overview") && (
          <CloudOverviewSection
            account={account}
            connectionStatus={connectionStatus}
            deploymentStatus={deploymentStatus}
            bots={cloudBots}
            activeBotName={activeBot?.name ?? null}
            config={config}
            activityCount={activityLog.length}
            onSelectSection={(sec) => onChangeSection(sec)}
          />
        )}

        {show("bots") && (
          <CloudBotsSection
            bots={cloudBots}
            selectedBotId={config.botId}
            onConfigureBot={handleConfigureBotFromList}
            onNavigateApp={onNavigateApp}
          />
        )}

        {show("connect") && (
          <CloudConnectSection
            account={account}
            onSaveAccount={handleSaveAccount}
            onDisconnectAccount={handleDisconnectAccount}
          />
        )}

        {show("config") && (
          <CloudConfigSection
            bots={cloudBots}
            config={config}
            onApplyConfig={handleApplyConfig}
          />
        )}

        {show("terminals") && (
          <CloudTerminalsSection
            terminals={terminals}
            onRefreshDemoHeartbeat={handleRefreshDemoHeartbeat}
          />
        )}

        {show("monitor") && (
          <CloudMonitorSection
            deploymentStatus={deploymentStatus}
            positions={[]}
            activityLog={activityLog}
          />
        )}

        {show("controls") && (
          <CloudControlsSection
            deploymentStatus={deploymentStatus}
            hasSelectedBot={Boolean(activeBot)}
            activeBotName={activeBot?.name ?? null}
            onStartDemo={handleStartDemo}
            onStopDemo={handleStopDemo}
            onEmergencyStopDemo={handleEmergencyStopDemo}
            onResetEmergencyDemo={handleResetEmergencyDemo}
          />
        )}
      </div>
    </div>
  );
}
