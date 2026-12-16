import { redirect } from "next/navigation";
import { getPageSession } from "@/lib/auth/session";
import { env } from "@/lib/env";
import { ChatApp } from "@/components/chat/ChatApp";

export const metadata = { title: "Assistant" };

export default async function ChatPage() {
  const session = await getPageSession();
  if (!session) redirect("/workspace");
  return (
    <ChatApp
      me={{ firstName: session.firstName, lastName: session.lastName, isAdmin: session.isAdmin }}
      maxUploadMb={Math.round(env.maxUploadBytes / 1024 / 1024)}
    />
  );
}
