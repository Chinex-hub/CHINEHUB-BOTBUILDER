import type {
  CloudActivityEvent,
  CloudDemoPosition,
  CloudDeploymentStatus,
} from "../../types/cloud";
import { deploymentStatusClass, deploymentStatusLabel, formatEventTime } from "./cloudConstants";

interface CloudMonitorSectionProps {
  deploymentStatus: CloudDeploymentStatus;
  positions: CloudDemoPosition[];
  activityLog: CloudActivityEvent[];
}

export function CloudMonitorSection({
  deploymentStatus,
  positions,
  activityLog,
}: CloudMonitorSectionProps) {
  return (
    <section
      aria-labelledby="cloud-monitor-heading"
      className="bg-white border border-slate-200/90 rounded-lg overflow-hidden"
    >
      <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 id="cloud-monitor-heading" className="font-display text-base font-semibold text-slate-900">
            Trading Monitor
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Live account figures remain empty until real MT5 cloud telemetry is connected.
          </p>
        </div>
        <span className="text-xs font-medium text-amber-800 whitespace-nowrap">
          No Live Broker Feed
        </span>
      </div>

      {/* Account Summary Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 border-b border-slate-200">
        <div className="px-4 sm:px-6 py-4 space-y-1">
          <p className="text-xs text-slate-500">Execution Status</p>
          <p className={`text-sm font-semibold ${deploymentStatusClass(deploymentStatus)}`}>
            {deploymentStatus === "idle"
              ? "Offline (Demo mode)"
              : deploymentStatusLabel(deploymentStatus)}
          </p>
        </div>
        <div className="px-4 sm:px-6 py-4 space-y-1">
          <p className="text-xs text-slate-500">Trading Account Balance</p>
          <p className="text-lg font-bold text-slate-900 font-mono tabular-nums">—</p>
          <p className="text-[11px] text-slate-500">Awaiting live MT5 connection</p>
        </div>
        <div className="px-4 sm:px-6 py-4 space-y-1">
          <p className="text-xs text-slate-500">Trading Equity</p>
          <p className="text-lg font-bold text-slate-900 font-mono tabular-nums">—</p>
          <p className="text-[11px] text-slate-500">Awaiting live MT5 connection</p>
        </div>
      </div>

      {/* Open Positions */}
      <div className="px-4 sm:px-6 py-4 border-b border-slate-200 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-slate-800">Open Positions</h3>
          <span className="text-xs text-slate-500 font-mono tabular-nums">
            {positions.length} open
          </span>
        </div>

        {positions.length === 0 ? (
          <p className="text-xs text-slate-500 leading-relaxed py-2">
            No open positions. Phase 1 does not connect to MetaTrader brokers or fabricate live
            market trades.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-4 font-semibold">Symbol</th>
                  <th className="py-2 pr-4 font-semibold">Direction</th>
                  <th className="py-2 pr-4 font-semibold text-right">Lots</th>
                  <th className="py-2 pr-4 font-semibold text-right">Entry</th>
                  <th className="py-2 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                {positions.map((pos) => (
                  <tr key={pos.id}>
                    <td className="py-2 pr-4 font-semibold text-slate-900">{pos.symbol}</td>
                    <td className="py-2 pr-4 text-slate-700">{pos.direction}</td>
                    <td className="py-2 pr-4 text-right text-slate-700">{pos.lots.toFixed(2)}</td>
                    <td className="py-2 pr-4 text-right text-slate-700">{pos.entryPrice}</td>
                    <td className="py-2 text-slate-500">{pos.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Recent Trade & Control Activity */}
      <div className="px-4 sm:px-6 py-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-slate-800">
            Recent Trade &amp; Control Activity
          </h3>
          <span className="text-[11px] text-slate-500">Session demo log only</span>
        </div>

        {activityLog.length === 0 ? (
          <p className="text-xs text-slate-500 py-2">
            No demo activity recorded yet. Link a demo profile, apply a configuration, or test the
            demonstration controls below.
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {activityLog.map((ev) => (
              <li
                key={ev.id}
                className="py-2.5 flex flex-col sm:flex-row sm:items-baseline justify-between gap-1 text-xs"
              >
                <div className="min-w-0">
                  <span
                    className={`font-semibold ${
                      ev.tone === "danger"
                        ? "text-red-700"
                        : ev.tone === "warning"
                          ? "text-amber-800"
                          : ev.tone === "info"
                            ? "text-[#2572B8]"
                            : "text-slate-900"
                    }`}
                  >
                    {ev.action}
                  </span>
                  <span aria-hidden="true" className="text-slate-300 mx-1.5">·</span>
                  <span className="text-slate-600">{ev.detail}</span>
                </div>
                <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
                  {formatEventTime(ev.timestamp)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
