import type { TimeFrame } from "../../types/bot";
import type { CloudBotItem, CloudSectionId, CloudTradingConfig } from "../../types/cloud";

export const CLOUD_SECTIONS: Array<{ id: CloudSectionId; label: string; shortLabel: string }> = [
  { id: "overview", label: "Overview", shortLabel: "Overview" },
  { id: "bots", label: "My Trading Bots", shortLabel: "My Bots" },
  { id: "connect", label: "Connect MT5 Account", shortLabel: "Connect MT5" },
  { id: "config", label: "Trading Configuration", shortLabel: "Configuration" },
  { id: "terminals", label: "Cloud Terminal Management", shortLabel: "Terminals" },
  { id: "monitor", label: "Trading Monitor", shortLabel: "Monitor" },
  { id: "controls", label: "Automation Controls", shortLabel: "Controls" },
];

export const CLOUD_INSTRUMENTS = [
  "EURUSD",
  "GBPUSD",
  "USDJPY",
  "XAUUSD",
  "GBPJPY",
  "USDCAD",
  "AUDUSD",
  "US30",
  "NAS100",
  "BTCUSD",
] as const;

export const CLOUD_TIMEFRAMES: TimeFrame[] = [
  "M1",
  "M5",
  "M15",
  "M30",
  "H1",
  "H4",
  "D1",
];

export const DEMO_TEMPLATE_BOTS: CloudBotItem[] = [
  {
    id: "demo-tpl-gold-ema",
    name: "XAUUSD_EMA_Momentum_Template",
    source: "demo-template",
    platform: "mt5",
    strategyLabel: "Basic (Single Entry)",
    supportedInstruments: ["XAUUSD", "EURUSD"],
    supportedTimeframes: ["M5", "M15", "M30"],
    deploymentStatus: "idle",
  },
  {
    id: "demo-tpl-fx-breakout",
    name: "FX_Session_Breakout_Template",
    source: "demo-template",
    platform: "mt5",
    strategyLabel: "Range Breakout",
    supportedInstruments: ["EURUSD", "GBPUSD", "GBPJPY"],
    supportedTimeframes: ["M15", "M30", "H1"],
    deploymentStatus: "idle",
  },
];

export const DEFAULT_CLOUD_CONFIG: CloudTradingConfig = {
  botId: "",
  instrument: "EURUSD",
  timeframe: "M15",
  riskPercent: 1.0,
  maxDailyDrawdown: 5.0,
  maxSimultaneousTrades: 2,
};

export function deploymentStatusLabel(
  status: "idle" | "configured" | "demo-running" | "stopped" | "emergency-stopped"
): string {
  switch (status) {
    case "configured":
      return "Configured (Demo)";
    case "demo-running":
      return "Running (Demo only)";
    case "stopped":
      return "Stopped";
    case "emergency-stopped":
      return "Emergency stopped";
    default:
      return "Idle";
  }
}

export function deploymentStatusClass(
  status: "idle" | "configured" | "demo-running" | "stopped" | "emergency-stopped"
): string {
  switch (status) {
    case "demo-running":
      return "text-[#1A8A3E]";
    case "configured":
      return "text-[#2572B8]";
    case "stopped":
      return "text-slate-600";
    case "emergency-stopped":
      return "text-red-700";
    default:
      return "text-slate-500";
  }
}

export function connectionStatusLabel(
  status: "not-connected" | "demo-linked" | "disconnected"
): string {
  switch (status) {
    case "demo-linked":
      return "Demo profile linked";
    case "disconnected":
      return "Disconnected";
    default:
      return "Not connected";
  }
}

export function formatEventTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return iso;
  }
}
