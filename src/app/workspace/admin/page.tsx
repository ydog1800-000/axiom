"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Activity, Coins, KeyRound, Users, Zap, UserPlus } from "lucide-react";
import { api } from "@/lib/client/api";
import { Badge, Card, CardHeader, PageTitle, Spinner, Stat, fmt, fmtDateTime, PROVIDER_NAME } from "@/components/admin/ui";
import { DailyBars, HBars } from "@/components/admin/Charts";

type Overview = {
  totals: { users: number; activeCodes: number; creditsDistributed: number; creditsUsed: number; requests: number; inputTokens: number; outputTokens: number };
  providers: { provider: string; requests: number; credits: number }[];
  daily: { day: string; requests: number; credits: number; errors: number }[];
  recentActivity: { id: string; action: string; target: string | null; createdAt: string }[];
  recentUsage: { id: string; user: string; provider: string; model: string; credits: number; status: string; createdAt: string }[];
};

const ACTION: Record<string, string> = {
  user_created: "User created", user_updated: "User updated", user_suspended: "User suspended", user_reactivated: "User reactivated", user_deleted: "User deleted",
  code_disabled: "Code disabled", code_reactivated: "Code reactivated", code_revoked: "Code revoked", code_regenerated: "New code issued",
  credits_add: "Credits added", credits_remove: "Credits removed", credits_set_weekly: "Weekly allowance changed", credits_reset_weekly: "Weekly credits reset",
  settings_updated: "Settings updated", admin_login: "Admin signed in", user_login: "User signed in", login_failed: "Failed PIN attempt",
};

export default function OverviewPage() {
  const [data, setData] = useState<Overview | null>(null);
  const [metric, setMetric] = useState<"requests" | "credits">("requests");
  useEffect(() => { api<Overview>("/api/admin/stats").then(setData); }, []);
  if (!data) return <Spinner />;
  const t = data.totals;

  return (
    <>
      <PageTitle
        title="Overview"
        subtitle="Platform health at a glance"
        action={<Link href="/workspace/admin/users/new" className="inline-flex h-10 items-center gap-2 rounded-xl bg-glow px-4 text-sm font-medium text-night hover:brightness-110"><UserPlus className="size-4" /> Create user</Link>}
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Registered users" value={fmt(t.users)} icon={<Users className="size-4" />} />
        <Stat label="Active access codes" value={fmt(t.activeCodes)} icon={<KeyRound className="size-4" />} />
        <Stat label="Credits distributed" value={fmt(t.creditsDistributed)} icon={<Coins className="size-4" />} hint="Initial grants, top-ups and weekly allocations" />
        <Stat label="Credits used" value={fmt(t.creditsUsed)} icon={<Zap className="size-4" />} hint={t.creditsDistributed ? `${Math.round((t.creditsUsed / t.creditsDistributed) * 100)}% of distributed` : undefined} />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[2fr_1fr]">
        <Card>
          <CardHeader
            title="AI usage · last 14 days"
            subtitle={`${fmt(t.requests)} requests all-time · ${fmt(t.inputTokens + t.outputTokens)} tokens`}
            action={
              <div className="flex rounded-lg bg-night-3 p-0.5 text-xs">
                {(["requests", "credits"] as const).map((m) => (
                  <button key={m} onClick={() => setMetric(m)} className={`rounded-md px-2.5 py-1 capitalize transition ${metric === m ? "bg-night-4 text-white" : "text-fog"}`}>{m}</button>
                ))}
              </div>
            }
          />
          <div className="p-5"><DailyBars data={data.daily} valueKey={metric} label={metric === "requests" ? "Requests" : "Credits"} /></div>
        </Card>
        <Card>
          <CardHeader title="Requests by model" subtitle="Last 14 days" />
          <div className="p-5">
            <HBars rows={data.providers.sort((a, b) => b.requests - a.requests).map((p) => ({ label: PROVIDER_NAME[p.provider] ?? p.provider, value: p.requests, sub: `${fmt(p.credits)} cr` }))} />
          </div>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title="Recent activity" action={<Link href="/workspace/admin/activity" className="text-xs text-fog hover:text-white">View all</Link>} />
          <ul className="divide-y divide-edge/60">
            {data.recentActivity.length === 0 && <li className="px-5 py-8 text-center text-sm text-fog">Nothing yet</li>}
            {data.recentActivity.map((a) => (
              <li key={a.id} className="flex items-center gap-3 px-5 py-3 text-sm">
                <span className={`grid size-7 place-items-center rounded-lg ${a.action === "login_failed" ? "bg-rose-500/10 text-rose-300" : "bg-night-4 text-fog"}`}><Activity className="size-3.5" /></span>
                <span className="flex-1">{ACTION[a.action] ?? a.action}{a.target && <span className="text-fog"> · {a.target}</span>}</span>
                <span className="text-xs text-fog/70">{fmtDateTime(a.createdAt)}</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <CardHeader title="Latest AI requests" />
          <ul className="divide-y divide-edge/60">
            {data.recentUsage.length === 0 && <li className="px-5 py-8 text-center text-sm text-fog">No requests yet</li>}
            {data.recentUsage.map((u) => (
              <li key={u.id} className="flex items-center gap-3 px-5 py-3 text-sm">
                <span className="flex-1 truncate">{u.user} <span className="text-fog">· {PROVIDER_NAME[u.provider] ?? u.provider}</span></span>
                <Badge status={u.status} />
                <span className="w-14 text-right text-xs tabular-nums text-fog">{u.credits} cr</span>
                <span className="hidden text-xs text-fog/70 sm:inline">{fmtDateTime(u.createdAt)}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
