import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth/session";
import { getActivity } from "@/lib/admin/service";
import { handler } from "@/lib/security/request";

export const GET = handler(async (req: NextRequest) => {
  await requireAdmin(req);
  return NextResponse.json(await getActivity(Object.fromEntries(req.nextUrl.searchParams)));
});
