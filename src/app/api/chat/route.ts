import { after, type NextRequest } from "next/server";
import { requireSession } from "@/lib/auth/session";
import { rateLimit } from "@/lib/security/rate-limit";
import { assertSameOrigin, handler, HttpError, parseJson } from "@/lib/security/request";
import { getSettings } from "@/lib/settings";
import { afterChat, chatInput, prepareChat, runChat, type ChatOutcome } from "@/lib/chat/service";

export const runtime = "nodejs";
export const maxDuration = 300;

/**
 * Streams a model answer as Server-Sent Events:
 *   meta  → { conversationId, userMessageId, title, balance }
 *   delta → { text }
 *   done  → { messageId, cost, balance, usage }
 *   error → { code, message, balance }
 */
export const POST = handler(async (req: NextRequest) => {
  assertSameOrigin(req);
  const principal = await requireSession(req);
  const settings = await getSettings();
  const rl = await rateLimit(`chat:${principal.userId}`, settings.limits.requestsPerMinute, 60);
  if (!rl.ok) throw new HttpError(429, "rate_limited", "You're sending messages too quickly. Please slow down.", { retryAfterSec: rl.retryAfterSec });

  const input = await parseJson(req, chatInput, 256 * 1024);
  const prep = await prepareChat(principal, input); // throws (402, 503, …) before streaming starts

  const abort = new AbortController();
  req.signal.addEventListener("abort", () => abort.abort());
  let resolveDone!: (o: ChatOutcome | null) => void;
  const done = new Promise<ChatOutcome | null>((r) => (resolveDone = r));
  after(async () => {
    const outcome = await done;
    if (outcome) await afterChat(principal, prep, outcome).catch((e) => console.warn("[memory] failed", e));
  });

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let open = true;
      const send = (event: string, data: unknown) => {
        if (!open) return;
        try {
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        } catch {
          open = false;
        }
      };
      send("meta", { conversationId: prep.conversationId, userMessageId: prep.userMessage.id, title: prep.title, isNew: prep.isNewConversation, balance: prep.balance });
      const outcome = await runChat(principal, prep, abort.signal, { onText: (text) => send("delta", { text }) });
      if (outcome.error) send("error", { ...outcome.error, balance: outcome.balance });
      else send("done", { messageId: outcome.messageId, cost: outcome.cost, balance: outcome.balance, usage: { inputTokens: outcome.inputTokens, outputTokens: outcome.outputTokens } });
      resolveDone(outcome);
      if (open) controller.close();
    },
    cancel() {
      abort.abort();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
});
