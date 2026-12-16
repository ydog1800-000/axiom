"use client";
import { useEffect, useRef } from "react";
import { ArrowUp, ImagePlus, Loader2, Square, X, AlertCircle } from "lucide-react";
import type { Attachment, Provider } from "./types";

type Props = {
  value: string;
  onChange: (v: string) => void;
  onSend: () => void;
  onStop: () => void;
  onFiles: (files: File[]) => void;
  onRemoveAttachment: (localId: string) => void;
  attachments: Attachment[];
  streaming: boolean;
  provider: Provider | undefined;
  maxChars: number;
};

export function Composer(p: Props) {
  const ta = useRef<HTMLTextAreaElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const el = ta.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = Math.min(el.scrollHeight, 240) + "px";
  }, [p.value]);

  useEffect(() => { ta.current?.focus(); }, [p.provider?.id]);

  const uploading = p.attachments.some((a) => a.uploading);
  const canSend = !p.streaming && !uploading && !!p.provider?.available && (p.value.trim().length > 0 || p.attachments.some((a) => a.id && !a.error));

  return (
    <div className="mx-auto w-full max-w-3xl px-3 pb-3 sm:px-4 sm:pb-5">
      <div className="rounded-3xl border border-edge bg-night-2 shadow-[0_-10px_40px_-20px_rgba(0,0,0,0.6)] transition focus-within:border-glow/40">
        {p.attachments.length > 0 && (
          <div className="flex flex-wrap gap-2 px-3 pt-3">
            {p.attachments.map((a) => (
              <div key={a.localId} className="group relative size-20 animate-pop overflow-hidden rounded-xl border border-edge bg-night-3">
                {a.previewUrl && <img src={a.previewUrl} alt={a.originalName} className={`size-full object-cover ${a.uploading ? "opacity-40" : ""}`} />}
                {a.uploading && <Loader2 className="absolute inset-0 m-auto size-5 animate-spin text-white" />}
                {a.error && (
                  <div className="absolute inset-0 grid place-items-center bg-rose-950/80 p-1 text-center text-[10px] leading-tight text-rose-200" title={a.error}>
                    <AlertCircle className="size-4" />
                    {a.error.slice(0, 40)}
                  </div>
                )}
                <button onClick={() => p.onRemoveAttachment(a.localId!)} className="absolute right-1 top-1 grid size-5 place-items-center rounded-full bg-black/70 text-white opacity-90 transition hover:bg-black" aria-label="Remove image">
                  <X className="size-3" />
                </button>
              </div>
            ))}
          </div>
        )}
        <div className="flex items-end gap-2 p-2.5">
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            disabled={!p.provider?.vision}
            className="grid size-10 shrink-0 place-items-center rounded-2xl text-fog transition hover:bg-white/5 hover:text-white disabled:opacity-30"
            aria-label="Attach images"
            title="Attach images (or drag & drop / paste)"
          >
            <ImagePlus className="size-5" />
          </button>
          <input
            ref={fileInput}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            multiple
            hidden
            onChange={(e) => { p.onFiles(Array.from(e.target.files ?? [])); e.target.value = ""; }}
          />
          <textarea
            ref={ta}
            rows={1}
            value={p.value}
            maxLength={p.maxChars}
            onChange={(e) => p.onChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                if (canSend) p.onSend();
              }
            }}
            onPaste={(e) => {
              const files = Array.from(e.clipboardData.files).filter((f) => f.type.startsWith("image/"));
              if (files.length) { e.preventDefault(); p.onFiles(files); }
            }}
            placeholder={p.provider?.available ? `Message ${p.provider.label}…` : "No model is available"}
            className="dark-scroll max-h-60 min-h-10 flex-1 resize-none bg-transparent px-1 py-2.5 text-[15px] leading-relaxed outline-none placeholder:text-fog/50"
          />
          {p.streaming ? (
            <button onClick={p.onStop} className="grid size-10 shrink-0 place-items-center rounded-2xl bg-white text-night transition hover:bg-white/85" aria-label="Stop generating">
              <Square className="size-4 fill-current" />
            </button>
          ) : (
            <button onClick={p.onSend} disabled={!canSend} className="grid size-10 shrink-0 place-items-center rounded-2xl bg-glow text-night transition enabled:hover:brightness-110 disabled:bg-night-4 disabled:text-fog/50" aria-label="Send message">
              <ArrowUp className="size-5" />
            </button>
          )}
        </div>
      </div>
      <p className="mt-2 text-center text-[11px] text-fog/50">AI can make mistakes. Check important information.</p>
    </div>
  );
}
