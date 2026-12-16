"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowRight, Delete, Loader2, X } from "lucide-react";

const MAX = 16;
const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "del", "0", "enter"] as const;

export function PinPad() {
  const router = useRouter();
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [shake, setShake] = useState(0);
  const [busy, setBusy] = useState(false);
  const [success, setSuccess] = useState(false);
  const [pressed, setPressed] = useState<string | null>(null);

  const press = useCallback((k: string) => {
    if (busy || success) return;
    setError(null);
    if (k === "del") setPin((p) => p.slice(0, -1));
    else if (/^\d$/.test(k)) setPin((p) => (p.length < MAX ? p + k : p));
  }, [busy, success]);

  const submit = useCallback(async () => {
    if (busy || success) return;
    if (pin.length < 6) {
      setError("Enter your full PIN");
      setShake((s) => s + 1);
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin }),
        credentials: "same-origin",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error?.message ?? "Incorrect PIN");
        setShake((s) => s + 1);
        setPin("");
        return;
      }
      setSuccess(true);
      router.replace(data.redirect);
      router.refresh();
    } catch {
      setError("Network error — please try again");
      setShake((s) => s + 1);
    } finally {
      setBusy(false);
    }
  }, [pin, busy, success, router]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^\d$/.test(e.key)) { press(e.key); flash(e.key); }
      else if (e.key === "Backspace") { press("del"); flash("del"); }
      else if (e.key === "Enter") { e.preventDefault(); flash("enter"); submit(); }
      else if (e.key === "Escape") setPin("");
    };
    const onPaste = (e: ClipboardEvent) => {
      const digits = (e.clipboardData?.getData("text") ?? "").replace(/\D/g, "").slice(0, MAX);
      if (digits) { e.preventDefault(); setPin(digits); setError(null); }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("paste", onPaste);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("paste", onPaste); };
  }, [press, submit]);

  function flash(k: string) {
    setPressed(k);
    setTimeout(() => setPressed((p) => (p === k ? null : p)), 120);
  }

  const slots = Math.max(6, pin.length);

  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden px-6 py-10">
      <div aria-hidden className="pointer-events-none absolute -top-40 left-1/2 h-[520px] w-[520px] -translate-x-1/2 rounded-full bg-glow/15 blur-[120px]" />
      <div aria-hidden className="pointer-events-none absolute bottom-0 left-0 right-0 h-1/3 bg-gradient-to-t from-black/40 to-transparent" />

      <Link href="/" aria-label="Close" className="absolute right-5 top-5 rounded-full p-2 text-fog/60 transition hover:bg-white/5 hover:text-white">
        <X className="size-5" />
      </Link>

      <div className="relative w-full max-w-[340px] animate-fade-up">
        <div className="text-center">
          <div className={`mx-auto grid size-14 place-items-center rounded-2xl border border-edge bg-night-3 transition-all duration-500 ${success ? "scale-110 border-emerald-400/40 bg-emerald-400/10" : ""}`}>
            <span className={`size-2.5 rounded-full transition-colors ${success ? "bg-emerald-400" : error ? "bg-rose-400" : "bg-glow"} shadow-[0_0_18px_currentColor]`} />
          </div>
          <h1 className="mt-6 text-xl font-semibold tracking-tight">Enter PIN</h1>
          <p className="mt-1.5 text-sm text-fog">Use your access code to continue</p>
        </div>

        <div key={shake} className={`mt-9 flex h-6 flex-wrap items-center justify-center gap-3 ${shake ? "animate-shake" : ""}`} aria-live="polite" aria-label={`${pin.length} digits entered`}>
          {Array.from({ length: slots }, (_, i) => (
            <span
              key={i}
              className={`size-3 rounded-full transition-all duration-200 ${
                i < pin.length ? (error ? "bg-rose-400" : success ? "bg-emerald-400" : "bg-white") + " scale-100" : "scale-90 border border-edge bg-transparent"
              }`}
            />
          ))}
        </div>

        <p role="alert" className={`mt-4 h-5 text-center text-sm text-rose-400 transition-opacity ${error ? "opacity-100" : "opacity-0"}`}>
          {error ?? " "}
        </p>

        <div className="mt-6 grid grid-cols-3 gap-3">
          {KEYS.map((k) => {
            const isEnter = k === "enter";
            const isDel = k === "del";
            return (
              <button
                key={k}
                type="button"
                onClick={() => (isEnter ? submit() : press(k))}
                disabled={busy || success}
                aria-label={isDel ? "Delete" : isEnter ? "Enter" : k}
                className={`group grid h-[68px] place-items-center rounded-2xl text-2xl font-light transition-all duration-150 active:scale-95 disabled:opacity-60 ${
                  isEnter
                    ? "bg-glow text-night hover:brightness-110"
                    : isDel
                      ? "text-fog hover:bg-white/5 hover:text-white"
                      : "border border-edge/70 bg-night-2 hover:border-edge hover:bg-night-3"
                } ${pressed === k ? "scale-95 bg-night-4" : ""}`}
              >
                {isEnter ? busy ? <Loader2 className="size-6 animate-spin" /> : <ArrowRight className="size-6" /> : isDel ? <Delete className="size-6" /> : k}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={submit}
          disabled={busy || success || pin.length === 0}
          className="mt-5 h-12 w-full rounded-2xl bg-white text-sm font-semibold text-night transition hover:bg-white/90 disabled:cursor-not-allowed disabled:opacity-30"
        >
          {success ? "Unlocked" : busy ? "Checking…" : "Enter"}
        </button>
        <p className="mt-6 text-center text-xs text-fog/50">You can also type your PIN on the keyboard.</p>
      </div>
    </div>
  );
}
