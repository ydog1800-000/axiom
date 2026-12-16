"use client";
import { useEffect, useState } from "react";
import { Coins, Loader2 } from "lucide-react";
import { api } from "@/lib/client/api";
import { Drawer } from "./Drawer";
import type { Balance } from "./types";

type Tx = { id: string; type: string; amount: number; reason: string | null; createdAt: string };
const LABEL: Record<string, string> = {
  INITIAL: "Initial credits", WEEKLY_ALLOCATION: "Weekly allocation", ADMIN_ADD: "Credits added", ADMIN_REMOVE: "Credits removed",
  ADMIN_RESET_WEEKLY: "Weekly credits reset", ALLOWANCE_CHANGE: "Allowance changed", USAGE: "AI usage",
};

export function CreditsPanel({ open, onClose, unlimited }: { open: boolean; onClose: () => void; unlimited: boolean }) {
  const [data, setData] = useState<{ balance: Balance | null; transactions: Tx[] } | null>(null);
  useEffect(() => {
    if (open) api<{ balance: Balance | null; transactions: Tx[] }>("/api/credits/history").then(setData).catch(() => {});
  }, [open]);
  const b = data?.balance;
  return (
    <Drawer open={open} onClose={onClose} title="Credits" icon={<Coins className="size-5 text-glow" />}>
      <div className="p-5">
        {unlimited ? (
          <div className="rounded-2xl border border-glow/30 bg-glow/10 p-5 text-sm">
            <p className="font-semibold text-glow">Unlimited access</p>
            <p className="mt-1 text-fog">Administrator requests are never charged.</p>
          </div>
        ) : !data ? (
          <div className="grid place-items-center py-10"><Loader2 className="size-5 animate-spin text-fog" /></div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl border border-edge bg-night-3 p-4"><p className="text-xs text-fog">Available</p><p className="mt-1 text-2xl font-semibold tabular-nums">{b?.available ?? 0}</p></div>
              <div className="rounded-2xl border border-edge bg-night-3 p-4"><p className="text-xs text-fog">Used in total</p><p className="mt-1 text-2xl font-semibold tabular-nums">{b?.totalUsed ?? 0}</p></div>
              <div className="rounded-2xl border border-edge bg-night-3 p-4"><p className="text-xs text-fog">Weekly</p><p className="mt-1 text-lg font-semibold tabular-nums">{b?.weekly ?? 0}<span className="text-sm font-normal text-fog"> / {b?.weeklyAllowance ?? 0}</span></p></div>
              <div className="rounded-2xl border border-edge bg-night-3 p-4"><p className="text-xs text-fog">Extra (never expires)</p><p className="mt-1 text-lg font-semibold tabular-nums">{b?.bonus ?? 0}</p></div>
            </div>
            {b && <p className="mt-3 text-xs text-fog">Weekly credits refill on {new Date(b.nextResetAt).toLocaleString(undefined, { weekday: "long", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}. Unused weekly credits don&apos;t roll over.</p>}
            <h3 className="mt-8 text-sm font-medium">History</h3>
            <ul className="mt-3 divide-y divide-edge/60">
              {data.transactions.map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <div className="min-w-0">
                    <p>{LABEL[t.type] ?? t.type}</p>
                    <p className="truncate text-xs text-fog/70">{t.reason} · {new Date(t.createdAt).toLocaleString()}</p>
                  </div>
                  <span className={`shrink-0 tabular-nums ${t.amount < 0 ? "text-rose-300" : "text-emerald-300"}`}>{t.amount > 0 ? "+" : ""}{t.amount}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </Drawer>
  );
}
