import { redirect } from "next/navigation";
import { getPageSession } from "@/lib/auth/session";
import { AdminShell } from "@/components/admin/AdminShell";

export const metadata = { title: "Admin" };

/** Server-side gate: only an authenticated ADMIN session renders anything below. */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await getPageSession();
  if (!session) redirect("/workspace");
  if (!session.isAdmin) redirect("/workspace/chat");
  return <AdminShell name={session.firstName}>{children}</AdminShell>;
}
