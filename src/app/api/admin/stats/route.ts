import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth/session";
import { getOverview } from "@/lib/admin/service";
import { handler } from "@/lib/security/request";

export const GET = handler(async (req: NextRequest) => {
  await requireAdmin(req);
  return NextResponse.json(await getOverview());
});
