"use client";
import { useState } from "react";
import { Check, Copy, ShieldAlert } from "lucide-react";

/** Shows a freshly generated access code. It is displayed once — only a hash is stored. */
export function CodeReveal({ code, name }: { code: string; name?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="animate-pop rounded-2xl border border-glow/30 bg-gradient-to-br from-glow/10 to-transparent p-6">
      <p className="text-xs font-medium uppercase tracking-wider text-glow">Access code{name ? ` for ${name}` : ""}</p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <code data-testid="access-code" className="select-all rounded-xl bg-night px-5 py-3 font-mono text-2xl tracking-[0.15em] sm:text-3xl">{code}</code>
        <button
          onClick={() => { navigator.clipboard.writeText(code.replace(/-/g, "")); setCopied(true); setTimeout(() => setCopied(false), 2000); }}
          className="inline-flex h-11 items-center gap-2 rounded-xl bg-glow px-4 text-sm font-medium text-night hover:brightness-110"
        >
          {copied ? <Check className="size-4" /> : <Copy className="size-4" />} {copied ? "Copied" : "Copy code"}
        </button>
      </div>
      <p className="mt-4 flex items-start gap-2 text-xs text-fog">
        <ShieldAlert className="mt-0.5 size-4 shrink-0 text-amber-300" />
        Copy it now and hand it to the user privately. For security the code is stored only as a hash and can&apos;t be shown again — you can always issue a new one.
      </p>
    </div>
  );
}
