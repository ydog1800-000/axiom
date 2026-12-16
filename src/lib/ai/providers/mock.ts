import "server-only";
import { env } from "@/lib/env";
import type { GenerateRequest, ProviderAdapter, StreamEvent } from "@/lib/ai/types";
import { estimateTokens } from "@/lib/credits/pricing";

/**
 * Development-only provider. It never calls an external API and is labelled
 * "Mock (dev)" in the UI. It exists so the credit, memory and upload
 * pipelines can be exercised end-to-end without API keys. Disabled in production.
 */
export const mockAdapter: ProviderAdapter = {
  id: "MOCK",
  label: "Mock (dev)",
  vendor: "Local test double",
  vision: true,
  isConfigured: () => env.mockProviderEnabled,
  model: () => "mock-echo-1",
  async *stream(req: GenerateRequest): AsyncGenerator<StreamEvent> {
    const last = req.turns[req.turns.length - 1];
    const userText = last?.parts.map((p) => (p.type === "text" ? p.text : "")).join(" ") ?? "";
    const images = last?.parts.filter((p) => p.type === "image").length ?? 0;

    // Memory-extraction requests get a valid (empty) JSON answer.
    if (req.system.includes("MEMORY_EXTRACTION_V1")) {
      yield { type: "text", text: '{"memories": []}' };
      yield { type: "usage", inputTokens: estimateTokens(req.system + userText), outputTokens: 5 };
      return;
    }

    const memoryLines = req.system.split("\n").filter((l) => l.startsWith("- [")).slice(0, 5);
    const reply = [
      `**Mock response** (development provider — no external model was called).`,
      "",
      `You said: “${userText.slice(0, 300)}”`,
      images ? `\nI received **${images}** image(s).` : "",
      memoryLines.length ? `\nMemories in my context:\n${memoryLines.join("\n")}` : "\nNo memories were in my context.",
      "",
      "```ts\nconst answer: number = 6 * 7; // 42\n```",
    ].join("\n");

    for (const word of reply.split(/(?<=\s)/)) {
      if (req.signal?.aborted) throw Object.assign(new Error("aborted"), { name: "AbortError" });
      await new Promise((r) => setTimeout(r, 8));
      yield { type: "text", text: word };
    }
    const input = req.turns.reduce((n, t) => n + t.parts.reduce((m, p) => m + (p.type === "text" ? estimateTokens(p.text) : 1000), 0), estimateTokens(req.system));
    yield { type: "usage", inputTokens: input, outputTokens: estimateTokens(reply) };
  },
};
