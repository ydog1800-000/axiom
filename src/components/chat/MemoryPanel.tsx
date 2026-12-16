"use client";
import { useEffect, useState } from "react";
import { Brain, Loader2, Plus, Trash2 } from "lucide-react";
import { api } from "@/lib/client/api";
import { Drawer } from "./Drawer";
import type { MemoryEntry } from "./types";

const CATEGORY: Record<MemoryEntry["category"], { label: string; color: string }> = {
  IDENTITY: { label: "About you", color: "text-violet-300 bg-violet-400/10" },
  PREFERENCE: { label: "Preferences", color: "text-sky-300 bg-sky-400/10" },
  PROJECT: { label: "Projects", color: "text-amber-300 bg-amber-400/10" },
  GOAL: { label: "Goals", color: "text-emerald-300 bg-emerald-400/10" },
  FACT: { label: "Facts", color: "text-zinc-300 bg-zinc-400/10" },
};

export function MemoryPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [items, setItems] = useState<MemoryEntry[] | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmAll, setConfirmAll] = useState(false);

  useEffect(() => {
    if (open) api<{ memories: MemoryEntry[] }>("/api/memories").then((d) => setItems(d.memories)).catch(() => setItems([]));
  }, [open]);

  async function remove(id: string) {
    setItems((xs) => xs?.filter((x) => x.id !== id) ?? null);
    await api(`/api/memories/${id}`, { method: "DELETE" }).catch(() => {});
  }
  async function clearAll() {
    setConfirmAll(false);
    await api("/api/memories", { method: "DELETE" });
    setItems([]);
  }
  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (draft.trim().length < 3) return;
    setBusy(true);
    try {
      const d = await api<{ memories: MemoryEntry[] }>("/api/memories", { method: "POST", json: { content: draft.trim(), category: "FACT" } });
      setItems(d.memories);
      setDraft("");
    } finally {
      setBusy(false);
    }
  }

  const grouped = (Object.keys(CATEGORY) as MemoryEntry["category"][]).map((c) => ({ c, list: items?.filter((i) => i.category === c) ?? [] })).filter((g) => g.list.length);

  return (
    <Drawer open={open} onClose={onClose} title="Memory" icon={<Brain className="size-5 text-glow" />}>
      <div className="p-5">
        <p className="text-sm leading-relaxed text-fog">
          Useful details from your conversations are remembered here and shared with every model in future chats. Only you can see them. Delete anything you don&apos;t want remembered.
        </p>
        <form onSubmit={add} className="mt-4 flex gap-2">
          <input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={300} placeholder="Add something to remember…" className="h-10 flex-1 rounded-xl border border-edge bg-night-3 px-3 text-sm outline-none focus:border-glow/50" />
          <button disabled={busy || draft.trim().length < 3} className="grid size-10 place-items-center rounded-xl bg-glow text-night disabled:opacity-30" aria-label="Add memory">
            {busy ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
          </button>
        </form>

        {items === null ? (
          <div className="mt-10 grid place-items-center"><Loader2 className="size-5 animate-spin text-fog" /></div>
        ) : items.length === 0 ? (
          <div className="mt-10 rounded-2xl border border-dashed border-edge p-8 text-center text-sm text-fog">
            Nothing remembered yet. Try telling the assistant something like <i>“My name is Alex and I&apos;m learning programming.”</i>
          </div>
        ) : (
          <div className="mt-6 space-y-6">
            {grouped.map(({ c, list }) => (
              <div key={c}>
                <p className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-medium uppercase tracking-wide ${CATEGORY[c].color}`}>{CATEGORY[c].label}</p>
                <ul className="mt-2 space-y-1.5">
                  {list.map((m) => (
                    <li key={m.id} className="group flex items-start gap-3 rounded-xl border border-edge/60 bg-night-3/50 px-3.5 py-2.5 text-sm">
                      <span className="flex-1 leading-relaxed">{m.content}</span>
                      <button onClick={() => remove(m.id)} className="shrink-0 rounded-md p-1 text-fog opacity-60 transition hover:bg-rose-500/10 hover:text-rose-400 group-hover:opacity-100" aria-label="Delete memory">
                        <Trash2 className="size-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            <div className="border-t border-edge pt-4">
              {confirmAll ? (
                <div className="flex items-center gap-2 text-sm">
                  <span className="flex-1 text-rose-300">Delete all {items.length} memories?</span>
                  <button onClick={clearAll} className="rounded-lg bg-rose-500 px-3 py-1.5 font-medium text-white">Delete all</button>
                  <button onClick={() => setConfirmAll(false)} className="rounded-lg px-3 py-1.5 text-fog hover:text-white">Cancel</button>
                </div>
              ) : (
                <button onClick={() => setConfirmAll(true)} className="text-sm text-fog hover:text-rose-400">Forget everything</button>
              )}
            </div>
          </div>
        )}
      </div>
    </Drawer>
  );
}
