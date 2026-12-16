"use client";
import { useState } from "react";
import { Check, Copy, RotateCcw, AlertTriangle } from "lucide-react";
import { Markdown } from "./Markdown";
import { PROVIDER_STYLE } from "./ModelSelector";
import type { ChatMessage, Provider } from "./types";

export function MessageView({ m, isLast, onRegenerate, providers, canRegenerate }: { m: ChatMessage; isLast: boolean; onRegenerate: () => void; providers: Provider[]; canRegenerate: boolean }) {
  const [copied, setCopied] = useState(false);

  if (m.role === "USER") {
    return (
      <div className="flex animate-fade-up justify-end [animation-duration:300ms]">
        <div className="max-w-[85%] space-y-2">
          {m.attachments && m.attachments.length > 0 && (
            <div className="flex flex-wrap justify-end gap-2">
              {m.attachments.map((a) => (
                <a key={a.id || a.localId} href={a.previewUrl ?? `/api/uploads/${a.id}`} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-2xl border border-edge">
                  <img src={a.previewUrl ?? `/api/uploads/${a.id}`} alt={a.originalName} className="max-h-60 max-w-[240px] object-cover" />
                </a>
              ))}
            </div>
          )}
          {m.content && <div className="whitespace-pre-wrap break-words rounded-3xl rounded-br-lg bg-night-4 px-4 py-2.5 text-[15px] leading-relaxed">{m.content}</div>}
        </div>
      </div>
    );
  }

  const provider = providers.find((p) => p.id === m.provider);
  const style = m.provider ? PROVIDER_STYLE[m.provider] : PROVIDER_STYLE.MOCK;

  return (
    <div className="group flex animate-fade-up gap-3 [animation-duration:300ms]">
      <span className={`mt-0.5 grid size-8 shrink-0 place-items-center rounded-xl bg-gradient-to-br ${style.ring} to-night-3 text-sm`}>{style.glyph}</span>
      <div className="min-w-0 flex-1">
        <p className="mb-1 text-xs text-fog">{provider?.label ?? m.provider ?? "Assistant"}{m.model ? <span className="text-fog/50"> · {m.model}</span> : null}</p>
        {m.content ? (
          <div className="rounded-3xl rounded-tl-lg bg-night-2/60 px-4 py-3 ring-1 ring-edge/60">
            <Markdown content={m.content} />
            {m.streaming && <span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse rounded-sm bg-glow align-middle" />}
          </div>
        ) : m.streaming ? (
          <div className="inline-flex items-center gap-1.5 rounded-3xl rounded-tl-lg bg-night-2/60 px-4 py-4 ring-1 ring-edge/60" aria-label="Thinking">
            {[0, 1, 2].map((i) => <span key={i} className="size-2 animate-bounce rounded-full bg-fog" style={{ animationDelay: `${i * 150}ms` }} />)}
          </div>
        ) : null}
        {m.error && (
          <div className="mt-2 flex items-start gap-2 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" /> <span>{m.error}</span>
          </div>
        )}
        {!m.streaming && (m.content || m.error) && (
          <div className={`mt-1.5 flex items-center gap-1 text-fog transition ${isLast ? "opacity-100" : "opacity-0 group-hover:opacity-100"}`}>
            {m.content && (
              <button onClick={() => { navigator.clipboard.writeText(m.content); setCopied(true); setTimeout(() => setCopied(false), 1500); }} className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs transition hover:bg-white/5 hover:text-white" aria-label="Copy response">
                {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />} {copied ? "Copied" : "Copy"}
              </button>
            )}
            {isLast && canRegenerate && (
              <button onClick={onRegenerate} className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs transition hover:bg-white/5 hover:text-white" aria-label="Regenerate response">
                <RotateCcw className="size-3.5" /> Regenerate
              </button>
            )}
            {typeof m.creditCost === "number" && m.creditCost > 0 && <span className="ml-auto text-[11px] text-fog/50">{m.creditCost} credit{m.creditCost === 1 ? "" : "s"}</span>}
          </div>
        )}
      </div>
    </div>
  );
}
