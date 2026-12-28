import { useState } from "react";
import { ArrowRight, Code2, Download, Sliders, Sparkles } from "lucide-react";
import type { AppView } from "../types/bot";

interface HomeViewProps {
  onNavigate: (view: AppView, manualId?: string) => void;
}

const HERO_IMAGE = "/src/assets/images/hero_trading_bot_workspace_1798377274652.jpg";

export function HomeView({ onNavigate }: HomeViewProps) {
  const [imgError, setImgError] = useState(false);

  return (
    <div className="space-y-6">
      <section>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight mb-4 [text-wrap:balance]">
          Forex AI Trading Bot Builder — No Coding Required
        </h1>

        <div className="bg-white border border-slate-200/90 rounded-lg p-4 sm:p-8 space-y-5 sm:space-y-6">
          <p className="text-[15px] leading-relaxed text-slate-700 max-w-3xl">
            CHINEXHUB lets you build custom automated trading bots for{" "}
            <strong className="font-semibold text-slate-900">MetaTrader 5 (MT5)</strong> and{" "}
            <strong className="font-semibold text-slate-900">MetaTrader 4 (MT4)</strong> without
            writing a single line of MQL code. Configure rules step by step with technical
            indicators, or simply describe your strategy idea in plain English—then download
            ready-to-compile <span className="font-mono text-[13px] text-slate-900">.mq5</span>,{" "}
            <span className="font-mono text-[13px] text-slate-900">.mq4</span>, and{" "}
            <span className="font-mono text-[13px] text-slate-900">.set</span> preset files.
          </p>

          {/* Primary Action Paths */}
          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => onNavigate("builder")}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#45A852] hover:bg-[#388E43] rounded-md transition-colors whitespace-nowrap"
            >
              <Sliders className="w-4 h-4 shrink-0" />
              <span>Create New Bot</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate("idea")}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#4A0D6B] hover:bg-[#380754] rounded-md transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>Build from an Idea</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate("manual", "how-to-install")}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-medium text-[#2572B8] hover:text-[#1E5F9B] hover:bg-slate-50 rounded-md transition-colors"
            >
              <span>How to install in MT5 / MT4</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
          </div>

          {/* Hero Visual Banner */}
          <div className="relative rounded-lg overflow-hidden border border-slate-200 bg-slate-900 min-h-[210px] sm:min-h-0 sm:aspect-[16/9]">
            {!imgError ? (
              <img
                src={HERO_IMAGE}
                alt="Minimalist forex trading workstation displaying a candlestick chart with moving average lines and entry arrows"
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-[#380754] via-[#1E293B] to-[#0F172A] flex items-center justify-center p-8 text-center">
                <div>
                  <Code2 className="w-10 h-10 text-amber-400 mx-auto mb-3" />
                  <p className="font-display text-xl font-bold text-white">
                    Indicators & Ideas to MetaTrader Expert Advisors
                  </p>
                </div>
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-transparent flex items-end p-4 sm:p-7">
              <div className="max-w-2xl">
                <p className="text-[11px] sm:text-xs font-medium text-amber-300 mb-1 sm:mb-1.5">
                  MetaTrader 5 (.mq5) · MetaTrader 4 (.mq4) · Preset Files (.set)
                </p>
                <h2 className="font-display text-base sm:text-2xl font-bold text-white leading-snug">
                  Supports breakout, trend, reversal, grid, hedging, recovery zone, and martingale
                  strategies.
                </h2>
              </div>
            </div>
          </div>

          {/* Three-Column Workflow Breakdown */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-2 border-t border-slate-100">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Sliders className="w-4 h-4 text-[#2572B8] shrink-0" />
                <span>01. Configure or Describe</span>
              </div>
              <p className="text-sm text-slate-600 leading-relaxed">
                Pick from 12 technical indicators, timeframes, Stop Loss, Take Profit, and session
                hours—or write your strategy concept in plain English.
              </p>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Code2 className="w-4 h-4 text-[#4A0D6B] shrink-0" />
                <span>02. Generate & Refine</span>
              </div>
              <p className="text-sm text-slate-600 leading-relaxed">
                Receive readable MQL5 and MQL4 Expert Advisor source code with risk sizing, magic
                number filtering, and follow-up AI refinements.
              </p>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Download className="w-4 h-4 text-[#45A852] shrink-0" />
                <span>03. Download & Install</span>
              </div>
              <p className="text-sm text-slate-600 leading-relaxed">
                Drop the downloaded file into your MetaTrader Experts folder, compile in MetaEditor
                (F7), load your .set preset, and test in Strategy Tester.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
