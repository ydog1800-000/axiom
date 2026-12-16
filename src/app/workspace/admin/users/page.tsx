"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Search, UserPlus } from "lucide-react";
import { api } from "@/lib/client/api";
import { Badge, Card, PageTitle, Spinner, fmt, fmtDate, inputCls } from "@/components/admin/ui";

type Row = {
  id: string; firstName: string; lastName: string; username: string | null; accountStatus: string; codeStatus: string; codeLast4: string | null;
  available: number; weekly: number; bonus: number; weeklyAllowance: number; totalUsed: number; expiresAt: string | null; lastUsedAt: string | null;
};

const FILTERS = [
  ["all", "All"], ["active", "Active"], ["disabled", "Disabled"], ["revoked", "Revoked"], ["expired", "Expired"], ["suspended", "Suspended"], ["no_credits", "Out of credits"],
] as const;

export default function UsersPage() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [status, setStatus] = useState("all");
  const [sort, setSort] = useState("created");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ rows: Row[]; total: number; pageSize: number } | null>(null);

  useEffect(() => { const t = setTimeout(() => setDebounced(q), 250); return () => clearTimeout(t); }, [q]);
  useEffect(() => { setPage(1); }, [debounced, status, sort]);
  useEffect(() => {
    const params = new URLSearchParams({ q: debounced, status, sort, page: String(page) });
    api<{ rows: Row[]; total: number; pageSize: number }>(`/api/admin/users?${params}`).then(setData);
  }, [debounced, status, sort, page]);

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <>
      <PageTitle
        title="Users & credits"
        subtitle={data ? `${fmt(data.total)} user${data.total === 1 ? "" : "s"}` : " "}
        action={<Link href="/workspace/admin/users/new" className="inline-flex h-10 items-center gap-2 rounded-xl bg-glow px-4 text-sm font-medium text-night hover:brightness-110"><UserPlus className="size-4" /> Create user</Link>}
      />
      <Card>
        <div className="flex flex-col gap-3 border-b border-edge/70 p-4 lg:flex-row lg:items-center">
          <label className="relative flex-1">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fog" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, username or last 4 digits of code" className={`${inputCls} pl-9`} />
          </label>
          <div className="flex flex-wrap gap-1">
            {FILTERS.map(([v, l]) => (
              <button key={v} onClick={() => setStatus(v)} className={`rounded-lg px-2.5 py-1.5 text-xs transition ${status === v ? "bg-night-4 text-white" : "text-fog hover:text-white"}`}>{l}</button>
            ))}
          </div>
          <select value={sort} onChange={(e) => setSort(e.target.value)} className={`${inputCls} w-auto`} aria-label="Sort">
            <option value="created">Newest first</option><option value="name">Name</option><option value="used">Most credits used</option><option value="credits">Most extra credits</option>
          </select>
        </div>
        {!data ? <Spinner /> : data.rows.length === 0 ? (
          <p className="px-5 py-16 text-center text-sm text-fog">No users match.</p>
        ) : (
          <div className="dark-scroll overflow-x-auto">
            <table className="w-full min-w-[960px] text-sm">
              <thead>
                <tr className="border-b border-edge/70 text-left text-xs text-fog">
                  <th className="px-5 py-3 font-medium">First name</th>
                  <th className="px-3 py-3 font-medium">Last name</th>
                  <th className="px-3 py-3 font-medium">Access code</th>
                  <th className="px-3 py-3 text-right font-medium">Available</th>
                  <th className="px-3 py-3 text-right font-medium">Weekly allowance</th>
                  <th className="px-3 py-3 text-right font-medium">Credits used</th>
                  <th className="px-3 py-3 font-medium">Expires</th>
                  <th className="px-5 py-3 font-medium">Account</th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((r) => (
                  <tr key={r.id} onClick={() => router.push(`/workspace/admin/users/${r.id}`)} className="cursor-pointer border-b border-edge/40 transition hover:bg-white/[0.025]">
                    <td className="px-5 py-3.5 font-medium">{r.firstName}{r.username && <span className="ml-1.5 text-xs font-normal text-fog">@{r.username}</span>}</td>
                    <td className="px-3 py-3.5">{r.lastName}</td>
                    <td className="px-3 py-3.5"><div className="flex items-center gap-2"><Badge status={r.codeStatus} />{r.codeLast4 && <span className="font-mono text-xs text-fog">••••{r.codeLast4}</span>}</div></td>
                    <td className={`px-3 py-3.5 text-right tabular-nums ${r.available === 0 ? "text-rose-300" : ""}`}>{fmt(r.available)}</td>
                    <td className="px-3 py-3.5 text-right tabular-nums text-fog">{fmt(r.weeklyAllowance)}</td>
                    <td className="px-3 py-3.5 text-right tabular-nums text-fog">{fmt(r.totalUsed)}</td>
                    <td className="px-3 py-3.5 text-fog">{fmtDate(r.expiresAt)}</td>
                    <td className="px-5 py-3.5"><Badge status={r.accountStatus} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data && pages > 1 && (
          <div className="flex items-center justify-end gap-2 p-3 text-sm text-fog">
            <span>Page {page} of {pages}</span>
            <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded-lg p-1.5 hover:bg-white/5 disabled:opacity-30" aria-label="Previous page"><ChevronLeft className="size-4" /></button>
            <button disabled={page >= pages} onClick={() => setPage((p) => p + 1)} className="rounded-lg p-1.5 hover:bg-white/5 disabled:opacity-30" aria-label="Next page"><ChevronRight className="size-4" /></button>
          </div>
        )}
      </Card>
    </>
  );
}
