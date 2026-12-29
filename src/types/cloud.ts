import type { PlatformTarget, TimeFrame } from "./bot";

export type CloudSectionId =
  | "overview"
  | "bots"
  | "connect"
  | "config"
  | "terminals"
  | "monitor"
  | "controls";

export type CloudAccountType = "demo" | "live";

export type CloudConnectionStatus =
  | "not-connected"
  | "demo-linked"
  | "disconnected";

export type CloudDeploymentStatus =
  | "idle"
  | "configured"
  | "demo-running"
  | "stopped"
  | "emergency-stopped";

export interface CloudAccountProfile {
  brokerName: string;
  accountNumber: string;
  brokerServer: string;
  accountType: CloudAccountType;
  linkedAt: string;
}

export interface CloudBotItem {
  id: string;
  name: string;
  source: "saved-local" | "demo-template";
  platform: PlatformTarget;
  strategyLabel: string;
  supportedInstruments: string[];
  supportedTimeframes: TimeFrame[];
  deploymentStatus: CloudDeploymentStatus;
}

export interface CloudTradingConfig {
  botId: string;
  instrument: string;
  timeframe: TimeFrame;
  riskPercent: number;
  maxDailyDrawdown: number;
  maxSimultaneousTrades: number;
}

export interface CloudTerminalSlot {
  id: string;
  regionLabel: string;
  connectionStatus: CloudConnectionStatus;
  assignedBotName: string | null;
  lastHeartbeat: string | null;
  deploymentStatus: CloudDeploymentStatus;
}

export interface CloudActivityEvent {
  id: string;
  timestamp: string;
  action: string;
  detail: string;
  tone: "neutral" | "info" | "warning" | "danger";
}

export interface CloudDemoPosition {
  id: string;
  symbol: string;
  direction: "BUY" | "SELL";
  lots: number;
  entryPrice: string;
  status: string;
}
