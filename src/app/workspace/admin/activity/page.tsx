"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/client/api";
import { Badge, Card, CardHeader, PageTitle, Spinner, fmtDateTime, PROVIDER_NAME } from "@/components/admin/ui";

type Data = {
  page: number;
  audit: { id: string; action: string; target: string | null; reason: string | null; createdAt: string }[];
  usage: { id: string; user: string; provider: string; model: string; inputTokens: number; outputTokens: number; images: number; credits: number; isAdmin: boolean; status: string; errorCode: string | null; latencyMs: number; createdAt: string }[];
};

export default function ActivityPage() {
  const [tab, setTab] = useState<"usage" | "audit">("usage");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Data | null>(null);
  useEffect(() => { setData(null); api<Data>(`/api/admin/activity?page=${page}`).then(setData); }, [page]);

  return (
    <>
      <PageTitle title="Activity" subtitle="AI usage logs and administrative / security events" />
      <div className="mb-4 flex gap-1 rounded-xl bg-night-2 p-1 text-sm sm:w-fit">
        {(["usage", "audit"] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`flex-1 rounded-lg px-4 py-1.5 transition ${tab === t ? "bg-night-4 text-white" : "text-fog"}`}>{t === "usage" ? "AI requests" : "Audit log"}</button>
        ))}
      </div>
      <Card>
        <CardHeader title={tab === "usage" ? "AI requests" : "Audit log"} action={
          <div className="flex items-center gap-2 text-xs text-fog">
            <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded px-2 py-1 hover:bg-white/5 disabled:opacity-30">Newer</button>
            <span>Page {page}</span>
            <button onClick={() => setPage((p) => p + 1)} disabled={!!data && (tab === "usage" ? data.usage.length < 50 : data.audit.length < 50)} className="rounded px-2 py-1 hover:bg-white/5 disabled:opacity-30">Older</button>
          </div>
        } />
        {!data ? <Spinner /> : tab === "usage" ? (
          <div className="dark-scroll overflow-x-auto">
            <table className="w-full min-w-[860px] text-sm">
              <thead><tr className="border-b border-edge/70 text-left text-xs text-fog"><th className="px-5 py-2.5 font-medium">When</th><th className="px-3 py-2.5 font-medium">User</th><th className="px-3 py-2.5 font-medium">Model</th><th className="px-3 py-2.5 text-right font-medium">Tokens in/out</th><th className="px-3 py-2.5 text-right font-medium">Images</th><th className="px-3 py-2.5 text-right font-medium">Credits</th><th className="px-3 py-2.5 text-right font-medium">Latency</th><th className="px-5 py-2.5 font-medium">Status</th></tr></thead>
              <tbody>
                {data.usage.map((u) => (
                  <tr key={u.id} className="border-b border-edge/40">
                    <td className="whitespace-nowrap px-5 py-2.5 text-fog">{fmtDateTime(u.createdAt)}</td>
                    <td className="px-3 py-2.5">{u.user}</td>
                    <td className="px-3 py-2.5">{PROVIDER_NAME[u.provider] ?? u.provider} <span className="text-xs text-fog">{u.model}</span></td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-fog">{u.inputTokens.toLocaleString()} / {u.outputTokens.toLocaleString()}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-fog">{u.images}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{u.isAdmin ? <span className="text-glow">∞</span> : u.credits}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-fog">{(u.latencyMs / 1000).toFixed(1)}s</td>
                    <td className="px-5 py-2.5"><Badge status={u.status} />{u.errorCode && <span className="ml-2 text-xs text-fog">{u.errorCode}</span>}</td>
                  </tr>
                ))}
                {data.usage.length === 0 && <tr><td colSpan={8} className="py-12 text-center text-fog">No requests</td></tr>}
              </tbody>
            </table>
          </div>
        ) : (
          <ul className="divide-y divide-edge/60 text-sm">
            {data.audit.map((a) => (
              <li key={a.id} className="flex items-center gap-4 px-5 py-3">
                <span className="w-36 shrink-0 text-xs text-fog">{fmtDateTime(a.createdAt)}</span>
                <span className={`font-mono text-xs ${a.action === "login_failed" ? "text-rose-300" : "text-white/90"}`}>{a.action}</span>
                <span className="text-fog">{a.target}{a.reason ? ` (${a.reason})` : ""}</span>
              </li>
            ))}
            {data.audit.length === 0 && <li className="py-12 text-center text-fog">No events</li>}
          </ul>
        )}
      </Card>
    </>
  );
}
