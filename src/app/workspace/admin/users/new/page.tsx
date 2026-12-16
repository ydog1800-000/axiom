"use client";
import { useState } from "react";
import Link from "next/link";
import { UserPlus } from "lucide-react";
import { api, ApiError } from "@/lib/client/api";
import { Button, Card, CardHeader, Field, PageTitle, inputCls } from "@/components/admin/ui";
import { CodeReveal } from "@/components/admin/CodeReveal";

const empty = { firstName: "", lastName: "", username: "", weeklyCredits: "100", initialCredits: "0", expiresAt: "", notes: "" };

export default function CreateUserPage() {
  const [form, setForm] = useState(empty);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<{ id: string; name: string; code: string } | null>(null);
  const set = (k: keyof typeof empty) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErrors({}); setError(null);
    try {
      const d = await api<{ user: { id: string; firstName: string; lastName: string }; accessCode: string }>("/api/admin/users", {
        method: "POST",
        json: { ...form, username: form.username || null, expiresAt: form.expiresAt || null, notes: form.notes || null },
      });
      setCreated({ id: d.user.id, name: `${d.user.firstName} ${d.user.lastName}`, code: d.accessCode });
      setForm(empty);
    } catch (err) {
      const e = err as ApiError;
      const issues = (e.data?.issues as { path: string; message: string }[] | undefined) ?? [];
      if (issues.length) setErrors(Object.fromEntries(issues.map((i) => [i.path, i.message])));
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);

  return (
    <>
      <PageTitle title="Create user" subtitle="Create an account, issue an access code and assign weekly credits" />
      <div className="grid gap-6 xl:grid-cols-[1.3fr_1fr]">
        <Card>
          <CardHeader title="User details" />
          <form onSubmit={submit} className="grid gap-4 p-5 sm:grid-cols-2">
            <Field label="First name *" error={errors.firstName}><input required value={form.firstName} onChange={set("firstName")} className={inputCls} maxLength={80} /></Field>
            <Field label="Last name *" error={errors.lastName}><input required value={form.lastName} onChange={set("lastName")} className={inputCls} maxLength={80} /></Field>
            <Field label="Username" hint="Optional" error={errors.username}><input value={form.username} onChange={set("username")} className={inputCls} maxLength={40} placeholder="e.g. alex.m" /></Field>
            <Field label="Access expires" hint="Optional — leave empty for no expiry" error={errors.expiresAt}><input type="date" min={tomorrow} value={form.expiresAt} onChange={set("expiresAt")} className={inputCls} /></Field>
            <Field label="Credits per week *" hint="Refilled automatically at each weekly reset" error={errors.weeklyCredits}><input required type="number" min={0} max={1000000} value={form.weeklyCredits} onChange={set("weeklyCredits")} className={inputCls} /></Field>
            <Field label="Initial credit balance" hint="Optional one-time extra credits that never expire" error={errors.initialCredits}><input type="number" min={0} max={1000000} value={form.initialCredits} onChange={set("initialCredits")} className={inputCls} /></Field>
            <div className="sm:col-span-2"><Field label="Notes" hint="Private — only visible to administrators" error={errors.notes}><textarea value={form.notes} onChange={set("notes")} rows={3} maxLength={2000} className={`${inputCls} h-auto py-2.5`} /></Field></div>
            {error && <p className="text-sm text-rose-400 sm:col-span-2">{error}</p>}
            <div className="sm:col-span-2">
              <Button type="submit" loading={busy} className="w-full sm:w-auto"><UserPlus className="size-4" /> CREATE USER</Button>
            </div>
          </form>
        </Card>
        <div>
          {created ? (
            <div className="space-y-4">
              <CodeReveal code={created.code} name={created.name} />
              <div className="flex gap-2">
                <Link href={`/workspace/admin/users/${created.id}`} className="inline-flex h-10 items-center rounded-xl border border-edge bg-night-3 px-4 text-sm hover:border-fog/40">Manage user</Link>
                <Button variant="ghost" onClick={() => setCreated(null)}>Create another</Button>
              </div>
            </div>
          ) : (
            <Card className="p-6 text-sm text-fog">
              <p className="font-medium text-white">What happens next</p>
              <ol className="mt-3 list-decimal space-y-1.5 pl-5">
                <li>The user account is created.</li>
                <li>A unique 12-digit access code is generated and linked to it.</li>
                <li>The weekly allowance (and any initial credits) is assigned.</li>
                <li>Everything is saved in one database transaction.</li>
                <li>The code is shown here once, ready to copy.</li>
              </ol>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
