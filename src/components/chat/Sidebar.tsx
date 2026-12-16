"use client";
import { useMemo, useState } from "react";
import { Brain, Coins, LayoutDashboard, LogOut, MessageSquare, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import type { Balance, ConversationSummary } from "./types";

type Props = {
  conversations: ConversationSummary[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onNew: () => void;
  onDelete: (id: string) => void;
  onRename: (id: string, title: string) => void;
  onOpenMemory: () => void;
  onOpenCredits: () => void;
  onLogout: () => void;
  onClose?: () => void;
  user: { firstName: string; lastName: string; isAdmin: boolean };
  balance: Balance | null;
};

function groupLabel(date: Date) {
  const d = Math.floor((Date.now() - date.getTime()) / 86_400_000);
  if (d < 1) return "Today";
  if (d < 2) return "Yesterday";
  if (d < 7) return "Previous 7 days";
  if (d < 30) return "Previous 30 days";
  return "Older";
}

export function Sidebar(p: Props) {
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");

  const groups = useMemo(() => {
    const list = p.conversations.filter((c) => c.title.toLowerCase().includes(q.toLowerCase()));
    const out: { label: string; items: ConversationSummary[] }[] = [];
    for (const c of list) {
      const label = groupLabel(new Date(c.updatedAt));
      const g = out.find((x) => x.label === label);
      if (g) g.items.push(c); else out.push({ label, items: [c] });
    }
    return out;
  }, [p.conversations, q]);

  const pct = p.balance && p.balance.weeklyAllowance > 0 ? Math.min(100, (p.balance.weekly / p.balance.weeklyAllowance) * 100) : 0;

  return (
    <aside className="flex h-full w-full flex-col bg-night-2">
      <div className="flex items-center gap-2 p-3">
        <button onClick={p.onNew} className="flex flex-1 items-center gap-2.5 rounded-xl border border-edge bg-night-3 px-3.5 py-2.5 text-sm font-medium transition hover:border-glow/40 hover:bg-night-4">
          <Plus className="size-4" /> New conversation
        </button>
        {p.onClose && (
          <button onClick={p.onClose} className="rounded-xl p-2.5 text-fog hover:bg-white/5 md:hidden" aria-label="Close sidebar"><X className="size-5" /></button>
        )}
      </div>
      <div className="px-3 pb-2">
        <label className="flex items-center gap-2 rounded-xl bg-night-3/60 px-3 py-2 text-sm text-fog focus-within:ring-1 focus-within:ring-glow/40">
          <Search className="size-4" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search conversations" className="w-full bg-transparent text-white outline-none placeholder:text-fog/60" />
        </label>
      </div>

      <nav className="dark-scroll flex-1 overflow-y-auto px-2 pb-3">
        {groups.length === 0 && <p className="px-3 py-8 text-center text-sm text-fog/70">{q ? "No matches" : "No conversations yet"}</p>}
        {groups.map((g) => (
          <div key={g.label} className="mt-3">
            <p className="px-3 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-fog/60">{g.label}</p>
            {g.items.map((c) => (
              <div key={c.id} className={`group relative flex items-center rounded-lg transition ${c.id === p.activeId ? "bg-night-4" : "hover:bg-night-3"}`}>
                {editing === c.id ? (
                  <form
                    className="flex-1 px-2 py-1"
                    onSubmit={(e) => { e.preventDefault(); if (draft.trim()) p.onRename(c.id, draft.trim()); setEditing(null); }}
                  >
                    <input autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={() => setEditing(null)} maxLength={120} className="w-full rounded-md bg-night px-2 py-1.5 text-sm outline-none ring-1 ring-glow/50" />
                  </form>
                ) : (
                  <button onClick={() => p.onSelect(c.id)} className="flex min-w-0 flex-1 items-center gap-2.5 px-3 py-2 text-left text-sm">
                    <MessageSquare className="size-3.5 shrink-0 text-fog/60" />
                    <span className="truncate text-white/90">{c.title}</span>
                  </button>
                )}
                {editing !== c.id && (
                  <div className={`absolute right-1 flex items-center gap-0.5 rounded-md bg-gradient-to-l from-night-4 via-night-4 to-transparent pl-4 ${c.id === p.activeId ? "flex" : "hidden group-hover:flex"}`}>
                    <button onClick={() => { setEditing(c.id); setDraft(c.title); }} className="rounded p-1.5 text-fog hover:text-white" aria-label="Rename"><Pencil className="size-3.5" /></button>
                    <button onClick={() => p.onDelete(c.id)} className="rounded p-1.5 text-fog hover:text-rose-400" aria-label="Delete"><Trash2 className="size-3.5" /></button>
                  </div>
                )}
              </div>
            ))}
          </div>
        ))}
      </nav>

      <div className="space-y-1 border-t border-edge p-3">
        <button onClick={p.onOpenMemory} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-fog transition hover:bg-white/5 hover:text-white">
          <Brain className="size-4" /> Memory
        </button>
        {p.user.isAdmin && (
          <a href="/workspace/admin" className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-fog transition hover:bg-white/5 hover:text-white">
            <LayoutDashboard className="size-4" /> Admin dashboard
          </a>
        )}
        <button onClick={p.onOpenCredits} className="w-full rounded-xl border border-edge bg-night-3/60 p-3 text-left transition hover:border-glow/30">
          <div className="flex items-center justify-between text-xs text-fog">
            <span className="inline-flex items-center gap-1.5"><Coins className="size-3.5" /> Credits</span>
            {p.user.isAdmin ? <span className="rounded-full bg-glow/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-glow">Unlimited</span> : <span className="text-white tabular-nums">{p.balance?.available ?? "—"}</span>}
          </div>
          {!p.user.isAdmin && p.balance && (
            <>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-night">
                <div className="h-full rounded-full bg-gradient-to-r from-glow to-sky-400 transition-all duration-700" style={{ width: `${pct}%` }} />
              </div>
              <p className="mt-1.5 text-[11px] text-fog/70">{p.balance.weekly}/{p.balance.weeklyAllowance} weekly{p.balance.bonus ? ` · +${p.balance.bonus} extra` : ""}</p>
            </>
          )}
        </button>
        <div className="flex items-center justify-between px-1 pt-1">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-glow/40 to-sky-500/30 text-xs font-semibold">{(p.user.firstName[0] ?? "?").toUpperCase()}{(p.user.lastName[0] ?? "").toUpperCase()}</span>
            <span className="truncate text-sm">{p.user.firstName} {p.user.lastName}</span>
          </div>
          <button onClick={p.onLogout} className="rounded-lg p-2 text-fog transition hover:bg-white/5 hover:text-white" aria-label="Sign out" title="Sign out"><LogOut className="size-4" /></button>
        </div>
      </div>
    </aside>
  );
}
