"use client";
import { use, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Ban, KeyRound, Minus, Plus, RefreshCw, RotateCcw, ShieldOff, Trash2, PlayCircle, PauseCircle } from "lucide-react";
import { api, ApiError } from "@/lib/client/api";
import { Badge, Button, Card, CardHeader, Field, Spinner, fmt, fmtDate, fmtDateTime, inputCls, PROVIDER_NAME } from "@/components/admin/ui";
import { CodeReveal } from "@/components/admin/CodeReveal";

type Detail = {
  user: { id: string; firstName: string; lastName: string; username: string | null; notes: string | null; status: string; accessExpiresAt: string | null; createdAt: string };
  code: { status: string; last4: string | null; lastUsedAt: string | null };
  codes: { id: string; last4: string; status: string; createdAt: string; lastUsedAt: string | null }[];
  balance: { weekly: number; bonus: number; available: number; weeklyAllowance: number; totalUsed: number; nextResetAt: string };
  transactions: { id: string; type: string; amount: number; weeklyAfter: number; bonusAfter: number; reason: string | null; createdAt: string }[];
  usage: { provider: string; requests: number; credits: number }[];
  memoriesCount: number;
  conversationsCount: number;
  newAccessCode?: string | null;
};

const TX: Record<string, string> = {
  INITIAL: "Initial credits", WEEKLY_ALLOCATION: "Weekly allocation", ADMIN_ADD: "Added by admin", ADMIN_REMOVE: "Removed by admin",
  ADMIN_RESET_WEEKLY: "Weekly reset (manual)", ALLOWANCE_CHANGE: "Allowance changed", USAGE: "AI usage",
};

export default function UserDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const [d, setD] = useState<Detail | null>(null);
  const [newCode, setNewCode] = useState<string | null>(null);
  const [amount, setAmount] = useState("50");
  const [reason, setReason] = useState("");
  const [weekly, setWeekly] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [edit, setEdit] = useState<{ firstName: string; lastName: string; username: string; expiresAt: string; notes: string } | null>(null);

  useEffect(() => { api<Detail>(`/api/admin/users/${id}`).then((x) => { setD(x); setWeekly(String(x.balance.weeklyAllowance)); }).catch(() => router.replace("/workspace/admin/users")); }, [id, router]);

  async function run(key: string, fn: () => Promise<Detail>, success: string) {
    setBusy(key); setMsg(null);
    try {
      const x = await fn();
      setD(x);
      setWeekly(String(x.balance.weeklyAllowance));
      if (x.newAccessCode) setNewCode(x.newAccessCode);
      setMsg({ ok: true, text: success });
    } catch (e) {
      setMsg({ ok: false, text: (e as ApiError).message });
    } finally {
      setBusy(null);
    }
  }

  const credits = (action: string, body: Record<string, unknown>, ok: string) =>
    run(action, () => api<Detail>(`/api/admin/users/${id}/credits`, { method: "POST", json: { action, reason: reason || undefined, ...body } }), ok);
  const code = (action: string, ok: string) => {
    if ((action === "revoke" || action === "regenerate") && !confirm(action === "revoke" ? "Permanently revoke this code? The user will be signed out and the code can never be used again." : "Issue a new code? The current code stops working immediately.")) return;
    return run(`code-${action}`, () => api<Detail>(`/api/admin/users/${id}/code`, { method: "POST", json: { action } }), ok);
  };
  const patch = (body: Record<string, unknown>, ok: string) => run("patch", () => api<Detail>(`/api/admin/users/${id}`, { method: "PATCH", json: body }), ok);

  async function remove() {
    if (!d || !confirm(`Delete ${d.user.firstName} ${d.user.lastName} and all their conversations, memories and history? This cannot be undone.`)) return;
    await api(`/api/admin/users/${id}`, { method: "DELETE" });
    router.replace("/workspace/admin/users");
  }

  if (!d) return <Spinner />;
  const b = d.balance;
  const n = Math.max(0, Math.floor(Number(amount) || 0));

  return (
    <>
      <Link href="/workspace/admin/users" className="mb-4 inline-flex items-center gap-1.5 text-sm text-fog hover:text-white"><ArrowLeft className="size-4" /> All users</Link>
      <div className="mb-6 flex flex-wrap items-center gap-4">
        <span className="grid size-12 place-items-center rounded-2xl bg-gradient-to-br from-glow/40 to-sky-500/20 text-lg font-semibold">{d.user.firstName[0]}{d.user.lastName[0]}</span>
        <div className="flex-1">
          <h1 className="text-2xl font-semibold tracking-tight">{d.user.firstName} {d.user.lastName}</h1>
          <p className="text-sm text-fog">{d.user.username ? `@${d.user.username} · ` : ""}Created {fmtDate(d.user.createdAt)} · {d.conversationsCount} conversation{d.conversationsCount === 1 ? "" : "s"} · {d.memoriesCount} memor{d.memoriesCount === 1 ? "y" : "ies"}</p>
        </div>
        <Badge status={d.user.status} />
      </div>

      {msg && <p className={`mb-4 animate-fade-up rounded-xl px-4 py-2.5 text-sm [animation-duration:200ms] ${msg.ok ? "bg-emerald-400/10 text-emerald-300" : "bg-rose-400/10 text-rose-300"}`}>{msg.text}</p>}
      {newCode && <div className="mb-6"><CodeReveal code={newCode} name={`${d.user.firstName} ${d.user.lastName}`} /></div>}

      <div className="grid gap-4 xl:grid-cols-3">
        {/* Balance */}
        <Card className="xl:col-span-2">
          <CardHeader title="Credit balance" subtitle={`Weekly credits refill ${fmtDateTime(b.nextResetAt)}`} />
          <div className="grid grid-cols-2 gap-px bg-edge/60 sm:grid-cols-4">
            {[["Available", b.available], ["Weekly left", `${b.weekly} / ${b.weeklyAllowance}`], ["Extra credits", b.bonus], ["Used in total", b.totalUsed]].map(([l, v]) => (
              <div key={l as string} className="bg-night-2 p-5"><p className="text-xs text-fog">{l}</p><p className="mt-1 text-2xl font-semibold tabular-nums">{typeof v === "number" ? fmt(v) : v}</p></div>
            ))}
          </div>
          <div className="grid gap-5 p-5 lg:grid-cols-2">
            <div className="space-y-3">
              <p className="text-sm font-medium">Add or remove credits</p>
              <div className="flex gap-2">
                <input type="number" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} className={`${inputCls} w-28`} aria-label="Amount" />
                <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason (optional)" maxLength={300} className={inputCls} />
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" loading={busy === "add"} disabled={!n} onClick={() => credits("add", { amount: n }, `Added ${n} credits`)}><Plus className="size-3.5" /> Add {n || ""}</Button>
                <Button size="sm" variant="outline" loading={busy === "remove"} disabled={!n} onClick={() => credits("remove", { amount: n }, `Removed up to ${n} credits`)}><Minus className="size-3.5" /> Remove {n || ""}</Button>
              </div>
              <p className="text-xs text-fog/70">Added credits never expire. Removal takes extra credits first, then weekly.</p>
            </div>
            <div className="space-y-3">
              <p className="text-sm font-medium">Weekly allowance</p>
              <div className="flex gap-2">
                <input type="number" min={0} value={weekly} onChange={(e) => setWeekly(e.target.value)} className={`${inputCls} w-28`} aria-label="Weekly allowance" />
                <Button size="sm" variant="outline" className="h-10" loading={busy === "set_weekly"} onClick={() => credits("set_weekly", { amount: Math.max(0, Math.floor(Number(weekly) || 0)) }, "Weekly allowance updated")}>Save</Button>
              </div>
              <Button size="sm" variant="ghost" loading={busy === "reset_weekly"} onClick={() => credits("reset_weekly", {}, "Weekly credits reset to the full allowance")}><RotateCcw className="size-3.5" /> Reset weekly credits now</Button>
            </div>
          </div>
        </Card>

        {/* Access code */}
        <Card>
          <CardHeader title="Access code" />
          <div className="space-y-4 p-5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-lg tracking-widest">{d.code.last4 ? `••••-••••-${d.code.last4}` : "—"}</span>
              <Badge status={d.code.status} />
            </div>
            <p className="text-xs text-fog">Last used: {d.code.lastUsedAt ? fmtDateTime(d.code.lastUsedAt) : "never"} · Expires: {fmtDate(d.user.accessExpiresAt)}</p>
            <div className="grid gap-2">
              {d.code.status === "ACTIVE" || d.code.status === "EXPIRED" ? (
                <Button size="sm" variant="outline" loading={busy === "code-disable"} onClick={() => code("disable", "Code disabled — the user has been signed out")}><Ban className="size-3.5" /> Disable code</Button>
              ) : d.code.status === "DISABLED" ? (
                <Button size="sm" variant="outline" loading={busy === "code-reactivate"} onClick={() => code("reactivate", "Code reactivated")}><PlayCircle className="size-3.5" /> Reactivate code</Button>
              ) : null}
              {d.code.status !== "REVOKED" && d.code.status !== "NONE" && (
                <Button size="sm" variant="danger" loading={busy === "code-revoke"} onClick={() => code("revoke", "Code permanently revoked")}><ShieldOff className="size-3.5" /> Revoke permanently</Button>
              )}
              <Button size="sm" variant="ghost" loading={busy === "code-regenerate"} onClick={() => code("regenerate", "New access code issued")}><KeyRound className="size-3.5" /> Issue new code</Button>
            </div>
            <div className="border-t border-edge/70 pt-4">
              {d.user.status === "ACTIVE" ? (
                <Button size="sm" variant="ghost" loading={busy === "patch"} onClick={() => patch({ status: "SUSPENDED" }, "Account suspended")}><PauseCircle className="size-3.5" /> Suspend account</Button>
              ) : (
                <Button size="sm" variant="ghost" loading={busy === "patch"} onClick={() => patch({ status: "ACTIVE" }, "Account reactivated")}><PlayCircle className="size-3.5" /> Reactivate account</Button>
              )}
            </div>
          </div>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Credit history" subtitle="Every change to this user's balance" />
          <div className="dark-scroll max-h-[480px] overflow-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead><tr className="border-b border-edge/70 text-left text-xs text-fog"><th className="px-5 py-2.5 font-medium">When</th><th className="px-3 py-2.5 font-medium">Type</th><th className="px-3 py-2.5 font-medium">Details</th><th className="px-3 py-2.5 text-right font-medium">Change</th><th className="px-5 py-2.5 text-right font-medium">Balance after</th></tr></thead>
              <tbody>
                {d.transactions.map((t) => (
                  <tr key={t.id} className="border-b border-edge/40">
                    <td className="whitespace-nowrap px-5 py-2.5 text-fog">{fmtDateTime(t.createdAt)}</td>
                    <td className="px-3 py-2.5">{TX[t.type] ?? t.type}</td>
                    <td className="max-w-[260px] truncate px-3 py-2.5 text-fog" title={t.reason ?? ""}>{t.reason}</td>
                    <td className={`px-3 py-2.5 text-right tabular-nums ${t.amount < 0 ? "text-rose-300" : t.amount > 0 ? "text-emerald-300" : "text-fog"}`}>{t.amount > 0 ? "+" : ""}{t.amount}</td>
                    <td className="px-5 py-2.5 text-right tabular-nums text-fog">{t.weeklyAfter + t.bonusAfter}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
        <div className="space-y-4">
          <Card>
            <CardHeader title="Usage by model" />
            <ul className="divide-y divide-edge/60 text-sm">
              {d.usage.length === 0 && <li className="px-5 py-6 text-center text-fog">No AI requests yet</li>}
              {d.usage.map((u) => <li key={u.provider} className="flex justify-between px-5 py-3"><span>{PROVIDER_NAME[u.provider] ?? u.provider}</span><span className="tabular-nums text-fog">{u.requests} req · {fmt(u.credits)} cr</span></li>)}
            </ul>
          </Card>
          <Card>
            <CardHeader title="Profile" action={!edit && <Button size="sm" variant="ghost" onClick={() => setEdit({ firstName: d.user.firstName, lastName: d.user.lastName, username: d.user.username ?? "", expiresAt: d.user.accessExpiresAt?.slice(0, 10) ?? "", notes: d.user.notes ?? "" })}>Edit</Button>} />
            {edit ? (
              <form className="space-y-3 p-5" onSubmit={(e) => { e.preventDefault(); patch({ ...edit, username: edit.username || null, expiresAt: edit.expiresAt || null, notes: edit.notes || null }, "Profile saved").then(() => setEdit(null)); }}>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="First name"><input value={edit.firstName} onChange={(e) => setEdit({ ...edit, firstName: e.target.value })} className={inputCls} /></Field>
                  <Field label="Last name"><input value={edit.lastName} onChange={(e) => setEdit({ ...edit, lastName: e.target.value })} className={inputCls} /></Field>
                </div>
                <Field label="Username"><input value={edit.username} onChange={(e) => setEdit({ ...edit, username: e.target.value })} className={inputCls} /></Field>
                <Field label="Access expires" hint="Empty = never"><input type="date" value={edit.expiresAt} onChange={(e) => setEdit({ ...edit, expiresAt: e.target.value })} className={inputCls} /></Field>
                <Field label="Notes"><textarea value={edit.notes} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} rows={3} className={`${inputCls} h-auto py-2`} /></Field>
                <div className="flex gap-2"><Button size="sm" type="submit" loading={busy === "patch"}>Save</Button><Button size="sm" variant="ghost" type="button" onClick={() => setEdit(null)}>Cancel</Button></div>
              </form>
            ) : (
              <dl className="space-y-2 p-5 text-sm">
                <div className="flex justify-between"><dt className="text-fog">Access expires</dt><dd>{fmtDate(d.user.accessExpiresAt)}</dd></div>
                <div><dt className="text-fog">Notes</dt><dd className="mt-1 whitespace-pre-wrap text-white/80">{d.user.notes || "—"}</dd></div>
              </dl>
            )}
          </Card>
          <Card className="p-5">
            <p className="text-sm font-medium">Code history</p>
            <ul className="mt-2 space-y-1.5 text-xs text-fog">{d.codes.map((c) => <li key={c.id} className="flex items-center justify-between"><span className="font-mono">••••{c.last4} · {fmtDate(c.createdAt)}</span><Badge status={c.status} /></li>)}</ul>
            <Button size="sm" variant="danger" className="mt-5 w-full" onClick={remove}><Trash2 className="size-3.5" /> Delete user</Button>
          </Card>
        </div>
      </div>
      <p className="mt-6 flex items-center gap-1.5 text-xs text-fog/60"><RefreshCw className="size-3" /> All balance changes are applied atomically on the server and recorded in the ledger.</p>
    </>
  );
}
