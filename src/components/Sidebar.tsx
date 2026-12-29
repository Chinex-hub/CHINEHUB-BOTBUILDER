import { useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Cloud,
  HelpCircle,
  Home,
  Info,
  Settings,
  X,
} from "lucide-react";
import { CLOUD_SECTIONS } from "../features/cloud/cloudConstants";
import { MANUAL_ARTICLES } from "../data/manual";
import type { AppView } from "../types/bot";

interface SidebarProps {
  activeView: AppView;
  activeManualId: string;
  activeCloudSection?: string;
  savedBotsCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onNavigate: (view: AppView, subId?: string) => void;
}

export function Sidebar({
  activeView,
  activeManualId,
  activeCloudSection = "all",
  savedBotsCount,
  mobileOpen,
  onCloseMobile,
  onNavigate,
}: SidebarProps) {
  const [builderOpen, setBuilderOpen] = useState(true);
  const [cloudOpen, setCloudOpen] = useState(true);
  const [manualOpen, setManualOpen] = useState(true);
  const [supportOpen, setSupportOpen] = useState(true);

  function go(view: AppView, subId?: string) {
    onNavigate(view, subId);
    onCloseMobile();
  }

  const content = (
    <div className="flex flex-col gap-3">
      {/* Home Card */}
      <button
        type="button"
        onClick={() => go("home")}
        className={`w-full flex items-center gap-2.5 px-4 py-3 rounded-lg bg-white border text-sm font-semibold transition-colors text-left ${
          activeView === "home"
            ? "border-[#4A0D6B]/30 text-[#4A0D6B] bg-[#4A0D6B]/[0.03]"
            : "border-slate-200/90 text-slate-800 hover:text-[#4A0D6B]"
        }`}
      >
        <Home className="w-4 h-4 shrink-0" />
        <span className="whitespace-nowrap">Home</span>
      </button>

      {/* Bot Builder Section */}
      <div className="bg-white border border-slate-200/90 rounded-lg overflow-hidden">
        <button
          type="button"
          onClick={() => setBuilderOpen((v) => !v)}
          className="w-full flex items-center justify-between px-4 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition-colors"
        >
          <span className="flex items-center gap-2.5">
            <Settings className="w-4 h-4 text-slate-500 shrink-0" />
            <span className="whitespace-nowrap">Bot Builder</span>
          </span>
          {builderOpen ? (
            <ChevronUp className="w-4 h-4 text-slate-400" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-400" />
          )}
        </button>

        {builderOpen && (
          <div className="px-2 pb-3 pt-1 border-t border-slate-100 space-y-0.5">
            <button
              type="button"
              onClick={() => go("builder")}
              className={`w-full flex items-center gap-2 px-3 py-2 text-sm rounded-md text-left transition-colors ${
                activeView === "builder"
                  ? "text-[#4A0D6B] font-semibold bg-[#4A0D6B]/[0.06]"
                  : "text-[#2572B8] font-medium hover:bg-slate-50"
              }`}
            >
              <ChevronRight className="w-3.5 h-3.5 shrink-0 text-slate-400" />
              <span className="underline-offset-2 hover:underline whitespace-nowrap">
                Create New Bot
              </span>
            </button>
            <button
              type="button"
              onClick={() => go("idea")}
              className={`w-full flex items-center gap-2 px-3 py-2 text-sm rounded-md text-left transition-colors ${
                activeView === "idea"
                  ? "text-[#4A0D6B] font-semibold bg-[#4A0D6B]/[0.06]"
                  : "text-[#2572B8] font-medium hover:bg-slate-50"
              }`}
            >
              <ChevronRight className="w-3.5 h-3.5 shrink-0 text-slate-400" />
              <span className="underline-offset-2 hover:underline whitespace-nowrap">
                AI Idea to Bot
              </span>
            </button>
            <button
              type="button"
              onClick={() => go("my-bots")}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-sm rounded-md text-left transition-colors ${
                activeView === "my-bots" || activeView === "bot-result"
                  ? "text-[#4A0D6B] font-semibold bg-[#4A0D6B]/[0.06]"
                  : "text-[#2572B8] font-medium hover:bg-slate-50"
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <ChevronRight className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                <span className="underline-offset-2 hover:underline whitespace-nowrap">
                  My Bots
                </span>
              </span>
              {savedBotsCount > 0 && (
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  {savedBotsCount}
                </span>
              )}
            </button>
          </div>
        )}
      </div>

      {/* CHINEX CLOUD Section */}
      <div className="bg-white border border-slate-200/90 rounded-lg overflow-hidden">
        <button
          type="button"
          onClick={() => setCloudOpen((v) => !v)}
          className="w-full flex items-center justify-between px-4 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition-colors"
        >
          <span className="flex items-center gap-2.5">
            <Cloud className="w-4 h-4 text-slate-500 shrink-0" />
            <span className="whitespace-nowrap">CHINEX CLOUD</span>
          </span>
          {cloudOpen ? (
            <ChevronUp className="w-4 h-4 text-slate-400" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-400" />
          )}
        </button>

        {cloudOpen && (
          <div className="px-2 pb-3 pt-1 border-t border-slate-100 space-y-0.5">
            <button
              type="button"
              onClick={() => go("cloud", "all")}
              className={`w-full flex items-center gap-2 px-3 py-1.5 text-[13px] rounded-md text-left transition-colors ${
                activeView === "cloud" && activeCloudSection === "all"
                  ? "text-[#4A0D6B] font-semibold bg-[#4A0D6B]/[0.06]"
                  : "text-[#2572B8] font-medium hover:bg-slate-50"
              }`}
            >
              <ChevronRight className="w-3.5 h-3.5 shrink-0 text-slate-400" />
              <span className="underline-offset-2 hover:underline whitespace-nowrap">
                Cloud Dashboard
              </span>
            </button>
            {CLOUD_SECTIONS.map((sec) => {
              const isActive = activeView === "cloud" && activeCloudSection === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => go("cloud", sec.id)}
                  className={`w-full flex items-center gap-2 px-3 py-1.5 text-[13px] rounded-md text-left transition-colors ${
                    isActive
                      ? "text-[#4A0D6B] font-semibold bg-[#4A0D6B]/[0.06]"
                      : "text-[#2572B8] font-medium hover:bg-slate-50"
                  }`}
                >
                  <ChevronRight className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                  <span className="min-w-0 lg:truncate underline-offset-2 hover:underline">
                    {sec.shortLabel}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* User Manual Section */}
      <div className="bg-white border border-slate-200/90 rounded-lg overflow-hidden">
        <button
          type="button"
          onClick={() => setManualOpen((v) => !v)}
          className="w-full flex items-center justify-between px-4 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition-colors"
        >
          <span className="flex items-center gap-2.5">
            <Info className="w-4 h-4 text-slate-500 shrink-0" />
            <span className="whitespace-nowrap">User Manual</span>
          </span>
          {manualOpen ? (
            <ChevronUp className="w-4 h-4 text-slate-400" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-400" />
          )}
        </button>

        {manualOpen && (
          <div className="px-2 pb-3 pt-1 border-t border-slate-100 space-y-0.5 lg:max-h-[420px] lg:overflow-y-auto custom-scrollbar">
            {MANUAL_ARTICLES.map((article) => {
              const isActive = activeView === "manual" && activeManualId === article.id;
              return (
                <button
                  key={article.id}
                  type="button"
                  onClick={() => go("manual", article.id)}
                  className={`w-full flex items-center gap-2 px-3 py-1.5 text-[13px] rounded-md text-left transition-colors ${
                    isActive
                      ? "text-[#4A0D6B] font-semibold bg-[#4A0D6B]/[0.06]"
                      : "text-[#2572B8] font-medium hover:bg-slate-50"
                  }`}
                >
                  <ChevronRight className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                  <span className="min-w-0 lg:truncate underline-offset-2 hover:underline">
                    {article.title}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Support Section */}
      <div className="bg-white border border-slate-200/90 rounded-lg overflow-hidden">
        <button
          type="button"
          onClick={() => setSupportOpen((v) => !v)}
          className="w-full flex items-center justify-between px-4 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition-colors"
        >
          <span className="flex items-center gap-2.5">
            <HelpCircle className="w-4 h-4 text-slate-500 shrink-0" />
            <span className="whitespace-nowrap">Support</span>
          </span>
          {supportOpen ? (
            <ChevronUp className="w-4 h-4 text-slate-400" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-400" />
          )}
        </button>

        {supportOpen && (
          <div className="px-2 pb-3 pt-1 border-t border-slate-100">
            <button
              type="button"
              onClick={() => go("support")}
              className={`w-full flex items-center gap-2 px-3 py-2 text-sm rounded-md text-left transition-colors ${
                activeView === "support"
                  ? "text-[#4A0D6B] font-semibold bg-[#4A0D6B]/[0.06]"
                  : "text-[#2572B8] font-medium hover:bg-slate-50"
              }`}
            >
              <ChevronRight className="w-3.5 h-3.5 shrink-0 text-slate-400" />
              <span className="underline-offset-2 hover:underline whitespace-nowrap">
                Contact Us
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sticky Sidebar */}
      <aside className="hidden lg:block w-[256px] shrink-0">
        <div className="sticky top-[80px]">{content}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/45"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative w-[290px] max-w-[86vw] bg-[#F4F6F9] h-full overflow-y-auto p-4 shadow-xl z-10 custom-scrollbar">
            <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-200">
              <span className="font-display font-bold text-[#4A0D6B] text-base">
                Navigation
              </span>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation menu"
                className="p-1.5 rounded-md text-slate-500 hover:text-slate-800 hover:bg-slate-200/70"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {content}
          </aside>
        </div>
      )}
    </>
  );
}
