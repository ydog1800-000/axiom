"use client";
import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import type { Provider, ProviderId } from "./types";

export const PROVIDER_STYLE: Record<ProviderId, { dot: string; ring: string; glyph: string }> = {
  OPENAI: { dot: "bg-emerald-400", ring: "from-emerald-400/30", glyph: "◎" },
  GEMINI: { dot: "bg-sky-400", ring: "from-sky-400/30", glyph: "✦" },
  ANTHROPIC: { dot: "bg-orange-400", ring: "from-orange-400/30", glyph: "✺" },
  MOCK: { dot: "bg-zinc-400", ring: "from-zinc-400/30", glyph: "◇" },
};

export function ModelSelector({ providers, value, onChange }: { providers: Provider[]; value: ProviderId | null; onChange: (id: ProviderId) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const current = providers.find((p) => p.id === value);

  useEffect(() => {
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition hover:bg-white/5"
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        {current ? (
          <>
            <span className={`size-2 rounded-full ${PROVIDER_STYLE[current.id].dot}`} />
            <span>{current.label}</span>
            <span className="hidden text-xs font-normal text-fog sm:inline">{current.model}</span>
          </>
        ) : (
          <span className="text-fog">No model available</span>
        )}
        <ChevronDown className={`size-4 text-fog transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div role="listbox" className="absolute left-0 top-full z-50 mt-2 w-[min(320px,calc(100vw-2rem))] animate-fade-up rounded-2xl border border-edge bg-night-2 p-1.5 shadow-2xl shadow-black/50 [animation-duration:200ms]">
          {providers.map((p) => (
            <button
              key={p.id}
              role="option"
              aria-selected={p.id === value}
              disabled={!p.available}
              onClick={() => { onChange(p.id); setOpen(false); }}
              className="flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition enabled:hover:bg-white/5 disabled:cursor-not-allowed"
            >
              <span className={`mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-gradient-to-br ${PROVIDER_STYLE[p.id].ring} to-transparent text-base ${p.available ? "" : "opacity-40"}`}>{PROVIDER_STYLE[p.id].glyph}</span>
              <span className="min-w-0 flex-1">
                <span className={`flex items-center gap-2 text-sm font-medium ${p.available ? "" : "text-fog"}`}>
                  {p.label}
                  <span className="text-xs font-normal text-fog">{p.vendor}</span>
                </span>
                <span className="mt-0.5 block truncate text-xs text-fog">
                  {p.available ? p.model : "Unavailable — API key not configured"}
                </span>
              </span>
              <span className="mt-1.5 flex items-center gap-1.5">
                {p.id === value && <Check className="size-4 text-glow" />}
                <span className={`size-1.5 rounded-full ${p.available ? "bg-emerald-400" : "bg-zinc-600"}`} title={p.available ? "Available" : "Unavailable"} />
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
