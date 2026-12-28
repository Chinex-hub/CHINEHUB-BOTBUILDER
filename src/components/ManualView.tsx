import { ArrowRight, Sliders } from "lucide-react";
import { MANUAL_ARTICLES } from "../data/manual";
import type { StrategyType } from "../types/bot";

interface ManualViewProps {
  articleId: string;
  onSelectArticle: (id: string) => void;
  onUseStrategyPreset: (strategy: StrategyType) => void;
}

export function ManualView({
  articleId,
  onSelectArticle,
  onUseStrategyPreset,
}: ManualViewProps) {
  const article = MANUAL_ARTICLES.find((a) => a.id === articleId) ?? MANUAL_ARTICLES[0];
  const currentIndex = MANUAL_ARTICLES.findIndex((a) => a.id === article.id);
  const nextArticle = MANUAL_ARTICLES[currentIndex + 1];

  return (
    <div className="space-y-5 max-w-[900px]">
      <div>
        <p className="text-xs font-medium text-slate-500 mb-1">
          User Manual · {article.category}
        </p>
        <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
          {article.title}
        </h1>
      </div>

      <article className="bg-white border border-slate-200/90 rounded-lg p-4 sm:p-8 space-y-5 sm:space-y-6">
        <p className="text-[15px] leading-relaxed text-slate-700 pb-4 border-b border-slate-100">
          {article.summary}
        </p>

        {article.sections.map((section, idx) => (
          <section key={idx} className="space-y-3">
            <h2 className="font-display text-lg font-semibold text-[#2572B8]">
              {section.heading}
            </h2>
            {section.body.map((para, pIdx) => (
              <p key={pIdx} className="text-sm leading-relaxed text-slate-700">
                {para}
              </p>
            ))}
            {section.bullets && (
              <ul className="space-y-1.5 text-sm text-slate-700 list-disc pl-5">
                {section.bullets.map((bullet, bIdx) => (
                  <li key={bIdx} className="leading-relaxed">
                    {bullet}
                  </li>
                ))}
              </ul>
            )}
            {section.codeHint && (
              <div className="bg-slate-900 text-slate-100 font-mono text-xs px-4 py-3 rounded-md overflow-x-auto">
                {section.codeHint}
              </div>
            )}
          </section>
        ))}

        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center justify-between gap-3 pt-4 border-t border-slate-100">
          {article.presetStrategy ? (
            <button
              type="button"
              onClick={() => onUseStrategyPreset(article.presetStrategy!)}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#45A852] hover:bg-[#388E43] rounded-md transition-colors"
            >
              <Sliders className="w-4 h-4 shrink-0" />
              <span>Use This Strategy in Builder</span>
            </button>
          ) : (
            <div className="hidden sm:block" />
          )}

          {nextArticle && (
            <button
              type="button"
              onClick={() => onSelectArticle(nextArticle.id)}
              className="inline-flex items-center justify-end gap-1.5 text-sm font-medium text-[#2572B8] hover:text-[#1E5F9B] text-right min-w-0"
            >
              <span className="break-words">Next: {nextArticle.title}</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
          )}
        </div>
      </article>
    </div>
  );
}
