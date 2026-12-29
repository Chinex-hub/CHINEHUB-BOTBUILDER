import { OctagonAlert, Play, RotateCcw, Square } from "lucide-react";
import type { CloudDeploymentStatus } from "../../types/cloud";
import { deploymentStatusClass, deploymentStatusLabel } from "./cloudConstants";

interface CloudControlsSectionProps {
  deploymentStatus: CloudDeploymentStatus;
  hasSelectedBot: boolean;
  activeBotName: string | null;
  onStartDemo: () => void;
  onStopDemo: () => void;
  onEmergencyStopDemo: () => void;
  onResetEmergencyDemo: () => void;
}

export function CloudControlsSection({
  deploymentStatus,
  hasSelectedBot,
  activeBotName,
  onStartDemo,
  onStopDemo,
  onEmergencyStopDemo,
  onResetEmergencyDemo,
}: CloudControlsSectionProps) {
  const isRunning = deploymentStatus === "demo-running";
  const isEmergency = deploymentStatus === "emergency-stopped";

  return (
    <section
      aria-labelledby="cloud-controls-heading"
      className="bg-white border border-slate-200/90 rounded-lg p-4 sm:p-6 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 pb-4 border-b border-slate-100">
        <div>
          <h2 id="cloud-controls-heading" className="font-display text-base font-semibold text-slate-900">
            Automation Controls
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Simulated lifecycle controls for Phase 1. No real orders are opened, modified, or
            closed.
          </p>
        </div>
        <span className="text-xs font-semibold text-amber-800 whitespace-nowrap">
          DEMONSTRATION ONLY
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
        <span className="font-semibold text-slate-800">Current State:</span>
        <span className={`font-semibold ${deploymentStatusClass(deploymentStatus)}`}>
          {deploymentStatusLabel(deploymentStatus)}
        </span>
        <span aria-hidden="true" className="text-slate-300">·</span>
        <span className="font-semibold text-slate-800">Selected Bot:</span>
        <span className="font-mono text-slate-900">{activeBotName || "None selected"}</span>
      </div>

      {isEmergency && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 text-red-900 rounded-md px-4 py-3 text-xs leading-relaxed flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <span>
            <strong className="font-semibold">Emergency Stop active (demonstration).</strong> All
            simulated automation is halted until you reset this demo lock.
          </span>
          <button
            type="button"
            onClick={onResetEmergencyDemo}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-red-800 bg-white border border-red-200 hover:bg-red-100 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Demo Lock</span>
          </button>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3 pt-1">
        <button
          type="button"
          onClick={onStartDemo}
          disabled={!hasSelectedBot || isRunning || isEmergency}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#45A852] hover:bg-[#388E43] disabled:opacity-50 disabled:cursor-not-allowed rounded-md transition-colors whitespace-nowrap"
        >
          <Play className="w-4 h-4 shrink-0" />
          <span>Start Bot (Demo)</span>
        </button>

        <button
          type="button"
          onClick={onStopDemo}
          disabled={!isRunning}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed rounded-md transition-colors whitespace-nowrap"
        >
          <Square className="w-4 h-4 shrink-0" />
          <span>Stop Bot (Demo)</span>
        </button>

        <button
          type="button"
          onClick={onEmergencyStopDemo}
          disabled={isEmergency}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-md transition-colors whitespace-nowrap sm:ml-auto"
        >
          <OctagonAlert className="w-4 h-4 shrink-0" />
          <span>Emergency Stop (Demo)</span>
        </button>
      </div>

      {!hasSelectedBot && (
        <p className="text-xs text-slate-500">
          Select and apply a bot in Trading Configuration before starting the demonstration runner.
        </p>
      )}
    </section>
  );
}
