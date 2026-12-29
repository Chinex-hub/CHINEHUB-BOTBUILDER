import { useState } from "react";
import { ShieldAlert, Unplug } from "lucide-react";
import type { CloudAccountProfile, CloudAccountType } from "../../types/cloud";

interface CloudConnectSectionProps {
  account: CloudAccountProfile | null;
  onSaveAccount: (profile: CloudAccountProfile) => void;
  onDisconnectAccount: () => void;
}

export function CloudConnectSection({
  account,
  onSaveAccount,
  onDisconnectAccount,
}: CloudConnectSectionProps) {
  const [brokerName, setBrokerName] = useState(account?.brokerName ?? "");
  const [accountNumber, setAccountNumber] = useState(account?.accountNumber ?? "");
  const [brokerServer, setBrokerServer] = useState(account?.brokerServer ?? "");
  const [accountType, setAccountType] = useState<CloudAccountType>(account?.accountType ?? "demo");
  const [formError, setFormError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSavedNotice(null);

    if (!brokerName.trim() || !accountNumber.trim() || !brokerServer.trim()) {
      setFormError("Please enter the broker name, account number, and broker server.");
      return;
    }

    if (!/^[0-9A-Za-z-]+$/.test(accountNumber.trim())) {
      setFormError("Account number should contain digits or letters only (no spaces).");
      return;
    }

    setFormError(null);
    onSaveAccount({
      brokerName: brokerName.trim(),
      accountNumber: accountNumber.trim(),
      brokerServer: brokerServer.trim(),
      accountType,
      linkedAt: new Date().toISOString(),
    });
    setSavedNotice(
      "Demonstration MT5 profile saved in memory for this session only. No real broker connection was opened."
    );
  }

  return (
    <section
      aria-labelledby="cloud-connect-heading"
      className="bg-white border border-slate-200/90 rounded-lg p-4 sm:p-6 space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 pb-4 border-b border-slate-100">
        <div>
          <h2 id="cloud-connect-heading" className="font-display text-base font-semibold text-slate-900">
            Connect MT5 Account
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Demonstration connection form for previewing your MT5 cloud profile layout.
          </p>
        </div>
        <span className="text-xs font-medium text-amber-800 whitespace-nowrap">
          Demonstration Form Only
        </span>
      </div>

      <div className="flex items-start gap-2.5 px-3.5 py-3 rounded-md bg-amber-50 border border-amber-200 text-xs text-amber-900 leading-relaxed">
        <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
        <p>
          <strong className="font-semibold">Do not enter trading passwords.</strong> Password
          collection is intentionally disabled in Phase 1. Account details entered here remain in
          temporary browser memory only and are never transmitted to any broker or stored on a
          server.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 max-w-2xl">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="cloud-broker-name"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Broker Name
            </label>
            <input
              id="cloud-broker-name"
              type="text"
              value={brokerName}
              onChange={(e) => setBrokerName(e.target.value)}
              placeholder="e.g., Exness, IC Markets, Deriv"
              className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2572B8]/30 focus:border-[#2572B8]"
            />
          </div>

          <div>
            <label
              htmlFor="cloud-account-number"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Account Number
            </label>
            <input
              id="cloud-account-number"
              type="text"
              inputMode="numeric"
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value)}
              placeholder="e.g., 50123456 (demo ID)"
              className="w-full h-10 px-3 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2572B8]/30 focus:border-[#2572B8]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="cloud-broker-server"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Broker Server
            </label>
            <input
              id="cloud-broker-server"
              type="text"
              value={brokerServer}
              onChange={(e) => setBrokerServer(e.target.value)}
              placeholder="e.g., MetaQuotes-Demo"
              className="w-full h-10 px-3 text-sm font-mono bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2572B8]/30 focus:border-[#2572B8]"
            />
          </div>

          <div>
            <span className="block text-xs font-semibold text-slate-700 mb-2">Account Type</span>
            <div className="flex items-center gap-5 h-9">
              <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                <input
                  type="radio"
                  name="cloud-account-type"
                  checked={accountType === "demo"}
                  onChange={() => setAccountType("demo")}
                  className="w-4 h-4 accent-[#2572B8]"
                />
                <span>Demo Account</span>
              </label>
              <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                <input
                  type="radio"
                  name="cloud-account-type"
                  checked={accountType === "live"}
                  onChange={() => setAccountType("live")}
                  className="w-4 h-4 accent-[#2572B8]"
                />
                <span>Live Account</span>
              </label>
            </div>
            {accountType === "live" && (
              <p className="mt-1 text-[11px] text-amber-800">
                Live execution is disabled in Phase 1. Saved purely as a non-connected label.
              </p>
            )}
          </div>
        </div>

        {formError && (
          <div
            role="alert"
            className="bg-red-50 border border-red-200 text-red-800 rounded-md px-3.5 py-2.5 text-xs"
          >
            {formError}
          </div>
        )}

        {savedNotice && (
          <div className="bg-blue-50 border border-blue-200 text-blue-900 rounded-md px-3.5 py-2.5 text-xs">
            {savedNotice}
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 pt-1">
          <button
            type="submit"
            className="inline-flex items-center justify-center px-5 py-2.5 text-sm font-semibold text-white bg-[#2572B8] hover:bg-[#1E5F9B] rounded-md transition-colors whitespace-nowrap"
          >
            {account ? "Update Demo Profile" : "Save Demo Connection"}
          </button>

          {account && (
            <button
              type="button"
              onClick={() => {
                onDisconnectAccount();
                setBrokerName("");
                setAccountNumber("");
                setBrokerServer("");
                setAccountType("demo");
                setSavedNotice(null);
              }}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-medium text-red-700 bg-white border border-red-200 hover:bg-red-50 rounded-md transition-colors whitespace-nowrap"
            >
              <Unplug className="w-4 h-4" />
              <span>Disconnect Demo Profile</span>
            </button>
          )}
        </div>
      </form>
    </section>
  );
}
