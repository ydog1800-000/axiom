import { redirect } from "next/navigation";
import { getPageSession } from "@/lib/auth/session";
import { PinPad } from "@/components/workspace/PinPad";

export const metadata = { title: "Enter PIN" };

export default async function PinPage() {
  const session = await getPageSession();
  if (session) redirect(session.isAdmin ? "/workspace/admin" : "/workspace/chat");
  return <PinPad />;
}
