import { ArrowRight } from "lucide-react";
import type {
  CloudAccountProfile,
  CloudBotItem,
  CloudConnectionStatus,
  CloudDeploymentStatus,
  CloudSectionId,
  CloudTradingConfig,
} from "../../types/cloud";
import {
  connectionStatusLabel,
  deploymentStatusClass,
  deploymentStatusLabel,
} from "./cloudConstants";

interface CloudOverviewSectionProps {
  account: CloudAccountProfile | null;
  connectionStatus: CloudConnectionStatus;
  deploymentStatus: CloudDeploymentStatus;
  bots: CloudBotItem[];
  activeBotName: string | null;
  config: CloudTradingConfig;
  activityCount: number;
  onSelectSection: (section: CloudSectionId) => void;
}

export function CloudOverviewSection({
  account,
  connectionStatus,
  deploymentStatus,
  bots,
  activeBotName,
  config,
  activityCount,
  onSelectSection,
}: CloudOverviewSectionProps) {
  const activeCount = deploymentStatus === "demo-running" ? 1 : 0;

  return (
    <section
      aria-labelledby="cloud-overview-heading"
      className="bg-white border border-slate-200/90 rounded-lg overflow-hidden"
    >
      <div className="px-4 sm:px-6 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 id="cloud-overview-heading" className="font-display text-base font-semibold text-slate-900">
            Overview
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Demonstration cloud workspace summary — awaiting live MT5 cloud infrastructure.
          </p>
        </div>
        <span className="text-xs font-medium text-amber-800 whitespace-nowrap">
          Demonstration Only
        </span>
      </div>

      {/* Key Metrics Grid separated by clean hairlines (no nested cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 border-b border-slate-100">
        <div className="px-4 sm:px-5 py-4 space-y-1">
          <p className="text-xs text-slate-500">Cloud Terminal Status</p>
          <p className={`text-sm font-semibold ${deploymentStatusClass(deploymentStatus)}`}>
            {deploymentStatus === "idle"
              ? "Awaiting Infra"
              : deploymentStatusLabel(deploymentStatus)}
          </p>
          <p className="text-[11px] text-slate-500 font-mono tabular-nums">CXH-MT5-DEMO-01</p>
        </div>

        <div className="px-4 sm:px-5 py-4 space-y-1 sm:border-t xl:border-t-0 border-slate-100">
          <p className="text-xs text-slate-500">Connected Accounts</p>
          <p className="text-xl font-bold text-slate-900 font-mono tabular-nums">
            {account ? 1 : 0}
          </p>
          <p className="text-[11px] text-slate-500">
            {account ? `${account.accountType.toUpperCase()} demo profile` : "No account linked"}
          </p>
        </div>

        <div className="px-4 sm:px-5 py-4 space-y-1 sm:border-t xl:border-t-0 border-slate-100">
          <p className="text-xs text-slate-500">Active Automated Bots</p>
          <p className="text-xl font-bold text-slate-900 font-mono tabular-nums">{activeCount}</p>
          <p className="text-[11px] text-slate-500">
            <span className="font-mono tabular-nums">{bots.length}</span> available in catalog
          </p>
        </div>

        <div className="px-4 sm:px-5 py-4 space-y-1 sm:border-t xl:border-t-0 border-slate-100">
          <p className="text-xs text-slate-500">Trading Activity Summary</p>
          <p className="text-sm font-semibold text-slate-900">
            No live trades
          </p>
          <p className="text-[11px] text-slate-500 font-mono tabular-nums">
            {activityCount} demo event{activityCount === 1 ? "" : "s"} logged
          </p>
        </div>

        <div className="px-4 sm:px-5 py-4 space-y-1 sm:border-t xl:border-t-0 border-slate-100 sm:col-span-2 xl:col-span-1">
          <p className="text-xs text-slate-500">Account Connection</p>
          <p className="text-sm font-semibold text-slate-900">
            {connectionStatusLabel(connectionStatus)}
          </p>
          <p className="text-[11px] text-slate-500">
            {account ? account.brokerServer : "Configure in Connect MT5"}
          </p>
        </div>
      </div>

      {/* Active Assignment Summary + Direct Actions */}
      <div className="px-4 sm:px-6 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="text-xs text-slate-600 leading-relaxed flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-semibold text-slate-800">Assigned Bot:</span>
          <span className="font-mono text-slate-900">{activeBotName || "None selected"}</span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span className="font-semibold text-slate-800">Target:</span>
          <span className="font-mono text-slate-900">
            {config.instrument} / {config.timeframe}
          </span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span className="font-semibold text-slate-800">Risk:</span>
          <span className="font-mono tabular-nums text-slate-900">
            {config.riskPercent.toFixed(1)}%
          </span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span className="font-semibold text-slate-800">Max DD:</span>
          <span className="font-mono tabular-nums text-slate-900">
            {config.maxDailyDrawdown.toFixed(1)}%
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onSelectSection("connect")}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2572B8] hover:text-[#1E5F9B] whitespace-nowrap"
          >
            <span>{account ? "Edit MT5 Profile" : "Connect MT5 Account"}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onSelectSection("controls")}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#4A0D6B] hover:bg-[#380754] rounded-md transition-colors whitespace-nowrap"
          >
            <span>Open Controls</span>
          </button>
        </div>
      </div>
    </section>
  );
}
