import { useEffect, useRef, useState } from "react";
import { HelpCircle } from "lucide-react";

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
        <div
          role="dialog"
          aria-label={title}
          className="absolute left-0 top-full mt-2 z-40 w-72 sm:w-80 bg-white border border-slate-200 rounded-lg shadow-lg p-3.5 text-left"
        >
          <p className="text-xs font-semibold text-slate-900 mb-1">{title}</p>
          <p className="text-xs text-slate-600 leading-relaxed">{text}</p>
        </div>
      )}
    </div>
  );
}
