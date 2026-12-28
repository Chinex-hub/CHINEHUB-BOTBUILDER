import { useEffect, useRef, useState } from "react";
import { HelpCircle, X } from "lucide-react";

interface HelpTooltipProps {
  title: string;
  text: string;
  label?: string;
}

export function HelpTooltip({ title, text, label }: HelpTooltipProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function handleOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [open]);

  return (
    <div ref={ref} className="relative inline-flex items-center">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={`Help: ${title}`}
        className="inline-flex items-center gap-1 text-[#2572B8] hover:text-[#1E5F9B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2572B8]/40 rounded"
      >
        <HelpCircle className="w-4 h-4 shrink-0" />
        {label && <span className="text-xs font-semibold whitespace-nowrap">{label}</span>}
      </button>
      {open && (
        <>
          <div
            className="fixed inset-0 bg-slate-900/25 z-40 sm:hidden"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-label={title}
            className="fixed left-3 right-3 bottom-4 z-50 sm:bottom-auto sm:left-0 sm:right-auto sm:top-full sm:mt-2 sm:absolute sm:w-80 sm:z-40 bg-white border border-slate-200 rounded-lg shadow-xl sm:shadow-lg p-4 sm:p-3.5 text-left"
          >
            <div className="flex items-start justify-between gap-2 mb-1">
              <p className="text-xs font-semibold text-slate-900">{title}</p>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close help"
                className="sm:hidden p-0.5 -m-0.5 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">{text}</p>
          </div>
        </>
      )}
    </div>
  );
}
