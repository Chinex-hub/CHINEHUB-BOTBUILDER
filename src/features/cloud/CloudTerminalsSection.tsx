import { RefreshCw } from "lucide-react";
import type { CloudTerminalSlot } from "../../types/cloud";
import {
  connectionStatusLabel,
  deploymentStatusClass,
  deploymentStatusLabel,
  formatEventTime,
} from "./cloudConstants";

interface CloudTerminalsSectionProps {
  terminals: CloudTerminalSlot[];
  onRefreshDemoHeartbeat: (terminalId: string) => void;
}

export function CloudTerminalsSection({
  terminals,
  onRefreshDemoHeartbeat,
}: CloudTerminalsSectionProps) {
  return (
    <section
      aria-labelledby="cloud-terminals-heading"
      className="bg-white border border-slate-200/90 rounded-lg overflow-hidden"
    >
      <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 id="cloud-terminals-heading" className="font-display text-base font-semibold text-slate-900">
            Cloud Terminal Management
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Simulated terminal slots representing future remote MT5 worker containers.
          </p>
        </div>
        <span className="text-xs font-medium text-amber-800 whitespace-nowrap">
          Demonstration Only
        </span>
      </div>

      {/* Mobile Cards */}
      <div className="md:hidden divide-y divide-slate-200">
        {terminals.map((term) => (
          <div key={term.id} className="p-4 space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-mono text-sm font-semibold text-slate-900">{term.id}</p>
                <p className="text-xs text-slate-500">{term.regionLabel}</p>
              </div>
              <span
                className={`text-xs font-semibold whitespace-nowrap ${deploymentStatusClass(
                  term.deploymentStatus
                )}`}
              >
                {deploymentStatusLabel(term.deploymentStatus)}
              </span>
            </div>

            <div className="text-xs text-slate-600 space-y-1">
              <p>
                <span className="font-semibold text-slate-700">Connection: </span>
                {connectionStatusLabel(term.connectionStatus)}
              </p>
              <p>
                <span className="font-semibold text-slate-700">Assigned Bot: </span>
                <span className="font-mono">{term.assignedBotName || "Unassigned"}</span>
              </p>
              <p>
                <span className="font-semibold text-slate-700">Last Heartbeat: </span>
                <span className="font-mono tabular-nums">
                  {term.lastHeartbeat ? formatEventTime(term.lastHeartbeat) : "No live signal"}
                </span>
              </p>
            </div>

            <button
              type="button"
              onClick={() => onRefreshDemoHeartbeat(term.id)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-50 border border-slate-200 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Record Demo Check</span>
            </button>
          </div>
        ))}
      </div>

      {/* Desktop Table */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
              <th className="py-2.5 px-5">Terminal Identifier</th>
              <th className="py-2.5 px-4">Connection Status</th>
              <th className="py-2.5 px-4">Assigned Bot</th>
              <th className="py-2.5 px-4">Last Heartbeat</th>
              <th className="py-2.5 px-4">Deployment Status</th>
              <th className="py-2.5 px-5 text-right">Check</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-sm text-slate-700">
            {terminals.map((term) => (
              <tr key={term.id} className="hover:bg-slate-50/70 transition-colors">
                <td className="py-3 px-5">
                  <p className="font-mono font-semibold text-slate-900 text-xs">{term.id}</p>
                  <p className="text-[11px] text-slate-500">{term.regionLabel}</p>
                </td>
                <td className="py-3 px-4 text-xs text-slate-700">
                  {connectionStatusLabel(term.connectionStatus)}
                </td>
                <td className="py-3 px-4 text-xs font-mono text-slate-800">
                  {term.assignedBotName || "Unassigned"}
                </td>
                <td className="py-3 px-4 text-xs font-mono tabular-nums text-slate-600">
                  {term.lastHeartbeat ? formatEventTime(term.lastHeartbeat) : "No live signal"}
                </td>
                <td className="py-3 px-4">
                  <span
                    className={`text-xs font-semibold whitespace-nowrap ${deploymentStatusClass(
                      term.deploymentStatus
                    )}`}
                  >
                    {deploymentStatusLabel(term.deploymentStatus)}
                  </span>
                </td>
                <td className="py-3 px-5 text-right">
                  <button
                    type="button"
                    onClick={() => onRefreshDemoHeartbeat(term.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Demo Check</span>
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
