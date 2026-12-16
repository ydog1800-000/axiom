import { NextResponse, type NextRequest } from "next/server";
import { requireSession } from "@/lib/auth/session";
import { listProviders } from "@/lib/ai/registry";
import { getSettings } from "@/lib/settings";
import { handler } from "@/lib/security/request";

export const GET = handler(async (req: NextRequest) => {
  await requireSession(req);
  const settings = await getSettings();
  return NextResponse.json({
    providers: listProviders().map((p) => ({ ...p, cost: settings.creditCosts[p.id] })),
    limits: { maxImagesPerMessage: settings.limits.maxImagesPerMessage, maxMessageChars: settings.limits.maxMessageChars },
  });
});
