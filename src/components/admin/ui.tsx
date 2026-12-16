"use client";
import { Loader2 } from "lucide-react";
import clsx from "clsx";

export function Card({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={clsx("rounded-2xl border border-edge bg-night-2 shadow-[0_1px_0_rgba(255,255,255,0.03)_inset]", className)}>{children}</div>;
}

export function CardHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-edge/70 px-5 py-4">
      <div>
        <h2 className="text-sm font-semibold">{title}</h2>
        {subtitle && <p className="mt-0.5 text-xs text-fog">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function Stat({ label, value, hint, icon }: { label: string; value: React.ReactNode; hint?: string; icon?: React.ReactNode }) {
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between text-xs text-fog">
        <span>{label}</span>
        <span className="text-fog/60">{icon}</span>
      </div>
      <p className="mt-3 text-3xl font-semibold tabular-nums tracking-tight">{value}</p>
      {hint && <p className="mt-1 text-xs text-fog/70">{hint}</p>}
    </Card>
  );
}

type BtnProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "danger" | "outline"; loading?: boolean; size?: "sm" | "md" };
export function Button({ variant = "primary", loading, size = "md", className, children, disabled, ...rest }: BtnProps) {
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      className={clsx(
        "inline-flex items-center justify-center gap-2 rounded-xl font-medium transition disabled:cursor-not-allowed disabled:opacity-40",
        size === "sm" ? "h-8 px-3 text-xs" : "h-10 px-4 text-sm",
        variant === "primary" && "bg-glow text-night hover:brightness-110",
        variant === "outline" && "border border-edge bg-night-3 hover:border-fog/40",
        variant === "ghost" && "text-fog hover:bg-white/5 hover:text-white",
        variant === "danger" && "border border-rose-500/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20",
        className,
      )}
    >
      {loading && <Loader2 className="size-4 animate-spin" />}
      {children}
    </button>
  );
}

export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-xs font-medium text-fog">{label}</span>
      <div className="mt-1.5">{children}</div>
      {error ? <span className="mt-1 block text-xs text-rose-400">{error}</span> : hint ? <span className="mt-1 block text-xs text-fog/60">{hint}</span> : null}
    </label>
  );
}

export const inputCls = "h-10 w-full rounded-xl border border-edge bg-night-3 px-3 text-sm outline-none transition placeholder:text-fog/40 focus:border-glow/60 focus:ring-2 focus:ring-glow/10";

const BADGE: Record<string, string> = {
  ACTIVE: "bg-emerald-400/10 text-emerald-300 ring-emerald-400/20",
  DISABLED: "bg-amber-400/10 text-amber-300 ring-amber-400/20",
  REVOKED: "bg-rose-400/10 text-rose-300 ring-rose-400/20",
  EXPIRED: "bg-zinc-400/10 text-zinc-300 ring-zinc-400/20",
  SUSPENDED: "bg-rose-400/10 text-rose-300 ring-rose-400/20",
  NONE: "bg-zinc-400/10 text-zinc-400 ring-zinc-400/20",
  SUCCESS: "bg-emerald-400/10 text-emerald-300 ring-emerald-400/20",
  ERROR: "bg-rose-400/10 text-rose-300 ring-rose-400/20",
  REJECTED: "bg-amber-400/10 text-amber-300 ring-amber-400/20",
};
export function Badge({ status, children }: { status: string; children?: React.ReactNode }) {
  return <span className={clsx("inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset", BADGE[status] ?? BADGE.NONE)}><span className="size-1.5 rounded-full bg-current" />{children ?? status.charAt(0) + status.slice(1).toLowerCase()}</span>;
}

export function PageTitle({ title, subtitle, action }: { title: string; subtitle?: string; action?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-fog">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function Spinner() {
  return <div className="grid place-items-center py-20"><Loader2 className="size-6 animate-spin text-fog" /></div>;
}

export const fmt = (n: number) => n.toLocaleString("en-US");
export const fmtDate = (s: string | null) => (s ? new Date(s).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }) : "—");
export const fmtDateTime = (s: string) => new Date(s).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });

export const PROVIDER_NAME: Record<string, string> = { OPENAI: "ChatGPT", GEMINI: "Gemini", ANTHROPIC: "Claude", MOCK: "Mock (dev)" };
