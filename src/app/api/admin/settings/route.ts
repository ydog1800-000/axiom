import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/session";
import { getSettings, saveSettings, settingsSchema } from "@/lib/settings";
import { rescheduleAllResets } from "@/lib/credits/ledger";
import { listProviders } from "@/lib/ai/registry";
import { assertSameOrigin, handler, parseJson } from "@/lib/security/request";

export const GET = handler(async (req: NextRequest) => {
  await requireAdmin(req);
  return NextResponse.json({ settings: await getSettings(), providers: listProviders() });
});

export const PUT = handler(async (req: NextRequest) => {
  assertSameOrigin(req);
  const admin = await requireAdmin(req);
  const next = await parseJson(req, settingsSchema);
  const prev = await getSettings();
  const saved = await saveSettings(next);
  if (prev.weeklyReset.dayOfWeek !== saved.weeklyReset.dayOfWeek || prev.weeklyReset.hourUtc !== saved.weeklyReset.hourUtc) {
    await rescheduleAllResets(saved.weeklyReset);
  }
  await prisma.auditLog.create({ data: { adminId: admin.adminId, action: "settings_updated" } });
  return NextResponse.json({ settings: saved, providers: listProviders() });
});
