"use client";
import { useEffect, useState } from "react";
import { Save } from "lucide-react";
import { api, ApiError } from "@/lib/client/api";
import { Button, Card, CardHeader, Field, PageTitle, Spinner, inputCls } from "@/components/admin/ui";

type Cost = { base: number; per1kInput: number; per1kOutput: number; perImage: number };
type Settings = {
  creditCosts: Record<"OPENAI" | "GEMINI" | "ANTHROPIC" | "MOCK", Cost>;
  weeklyReset: { dayOfWeek: number; hourUtc: number };
  limits: { maxOutputTokens: number; requestsPerMinute: number; maxImagesPerMessage: number; maxMessageChars: number };
  memory: { enabled: boolean; modelExtraction: boolean; maxInContext: number };
};
type ProviderInfo = { id: keyof Settings["creditCosts"]; label: string; model: string; available: boolean };

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const COST_FIELDS: [keyof Cost, string][] = [["base", "Per request"], ["per1kInput", "Per 1K input tokens"], ["per1kOutput", "Per 1K output tokens"], ["perImage", "Per image"]];

export default function SettingsPage() {
  const [s, setS] = useState<Settings | null>(null);
  const [providers, setProviders] = useState<ProviderInfo[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => { api<{ settings: Settings; providers: ProviderInfo[] }>("/api/admin/settings").then((d) => { setS(d.settings); setProviders(d.providers); }); }, []);
  if (!s) return <Spinner />;

  const num = (v: string) => (v === "" ? 0 : Number(v));
  const setCost = (p: keyof Settings["creditCosts"], k: keyof Cost, v: string) => setS({ ...s, creditCosts: { ...s.creditCosts, [p]: { ...s.creditCosts[p], [k]: num(v) } } });

  async function save() {
    setBusy(true); setMsg(null);
    try {
      const d = await api<{ settings: Settings }>("/api/admin/settings", { method: "PUT", json: s });
      setS(d.settings);
      setMsg({ ok: true, text: "Settings saved" });
    } catch (e) {
      const issues = ((e as ApiError).data?.issues as { path: string; message: string }[] | undefined) ?? [];
      setMsg({ ok: false, text: issues.length ? issues.map((i) => `${i.path}: ${i.message}`).join(" · ") : (e as Error).message });
    } finally { setBusy(false); }
  }

  const sample = (c: Cost) => Math.max(1, Math.ceil(c.base + 0.5 * c.per1kInput + 0.5 * c.per1kOutput));

  return (
    <>
      <PageTitle title="Settings" subtitle="Credit pricing, weekly reset schedule, limits and memory" action={<Button onClick={save} loading={busy}><Save className="size-4" /> Save changes</Button>} />
      {msg && <p className={`mb-4 rounded-xl px-4 py-2.5 text-sm ${msg.ok ? "bg-emerald-400/10 text-emerald-300" : "bg-rose-400/10 text-rose-300"}`}>{msg.text}</p>}

      <Card>
        <CardHeader title="Credit costs" subtitle="Cost = per request + tokens × rate + images × rate, rounded up (minimum 1). Administrators are never charged." />
        <div className="dark-scroll overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead><tr className="border-b border-edge/70 text-left text-xs text-fog"><th className="px-5 py-3 font-medium">Model</th>{COST_FIELDS.map(([, l]) => <th key={l} className="px-3 py-3 font-medium">{l}</th>)}<th className="px-5 py-3 text-right font-medium">Typical message*</th></tr></thead>
            <tbody>
              {(Object.keys(s.creditCosts) as (keyof Settings["creditCosts"])[]).filter((p) => p !== "MOCK" || providers.some((x) => x.id === "MOCK")).map((p) => {
                const info = providers.find((x) => x.id === p);
                return (
                  <tr key={p} className="border-b border-edge/40">
                    <td className="px-5 py-3"><p className="font-medium">{info?.label ?? p}</p><p className="text-xs text-fog">{info?.available ? info.model : "not configured"}</p></td>
                    {COST_FIELDS.map(([k]) => (
                      <td key={k} className="px-3 py-3"><input type="number" step="0.1" min={0} value={s.creditCosts[p][k]} onChange={(e) => setCost(p, k, e.target.value)} className={`${inputCls} w-28`} aria-label={`${p} ${k}`} /></td>
                    ))}
                    <td className="px-5 py-3 text-right tabular-nums text-fog">{sample(s.creditCosts[p])} cr</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="px-5 py-3 text-xs text-fog/60">* 500 input + 500 output tokens, no images.</p>
      </Card>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader title="Weekly reset" subtitle="When weekly credits refill (unused weekly credits expire)" />
          <div className="space-y-4 p-5">
            <Field label="Day"><select value={s.weeklyReset.dayOfWeek} onChange={(e) => setS({ ...s, weeklyReset: { ...s.weeklyReset, dayOfWeek: Number(e.target.value) } })} className={inputCls}>{DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}</select></Field>
            <Field label="Time (UTC)"><select value={s.weeklyReset.hourUtc} onChange={(e) => setS({ ...s, weeklyReset: { ...s.weeklyReset, hourUtc: Number(e.target.value) } })} className={inputCls}>{Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{String(h).padStart(2, "0")}:00</option>)}</select></Field>
            <p className="text-xs text-fog/70">Changing the schedule moves every user&apos;s next reset to the new time.</p>
          </div>
        </Card>
        <Card>
          <CardHeader title="Limits" />
          <div className="space-y-4 p-5">
            <Field label="Max output tokens per answer"><input type="number" min={256} max={32000} value={s.limits.maxOutputTokens} onChange={(e) => setS({ ...s, limits: { ...s.limits, maxOutputTokens: num(e.target.value) } })} className={inputCls} /></Field>
            <Field label="Requests per minute per user"><input type="number" min={1} max={600} value={s.limits.requestsPerMinute} onChange={(e) => setS({ ...s, limits: { ...s.limits, requestsPerMinute: num(e.target.value) } })} className={inputCls} /></Field>
            <Field label="Images per message"><input type="number" min={1} max={8} value={s.limits.maxImagesPerMessage} onChange={(e) => setS({ ...s, limits: { ...s.limits, maxImagesPerMessage: num(e.target.value) } })} className={inputCls} /></Field>
            <Field label="Max characters per message"><input type="number" min={500} max={100000} value={s.limits.maxMessageChars} onChange={(e) => setS({ ...s, limits: { ...s.limits, maxMessageChars: num(e.target.value) } })} className={inputCls} /></Field>
          </div>
        </Card>
        <Card>
          <CardHeader title="Memory" />
          <div className="space-y-4 p-5 text-sm">
            <Toggle label="Long-term memory" hint="Retrieve memories into context and save new ones" checked={s.memory.enabled} onChange={(v) => setS({ ...s, memory: { ...s.memory, enabled: v } })} />
            <Toggle label="Model-assisted extraction" hint="Use a configured model to find memories (rule-based extraction always runs). Not charged to users." checked={s.memory.modelExtraction} onChange={(v) => setS({ ...s, memory: { ...s.memory, modelExtraction: v } })} />
            <Field label="Memories included per request"><input type="number" min={1} max={50} value={s.memory.maxInContext} onChange={(e) => setS({ ...s, memory: { ...s.memory, maxInContext: num(e.target.value) } })} className={inputCls} /></Field>
          </div>
        </Card>
      </div>
    </>
  );
}

function Toggle({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="flex w-full items-start gap-3 text-left">
      <span className={`mt-0.5 flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition ${checked ? "bg-glow" : "bg-night-4"}`}><span className={`size-4 rounded-full bg-white transition ${checked ? "translate-x-4" : ""}`} /></span>
      <span><span className="block font-medium">{label}</span><span className="text-xs text-fog">{hint}</span></span>
    </button>
  );
}
