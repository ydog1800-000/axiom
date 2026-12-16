import "server-only";
import { GoogleGenAI, type Content, type Part } from "@google/genai";
import { env } from "@/lib/env";
import { ProviderError, type GenerateRequest, type ProviderAdapter, type StreamEvent } from "@/lib/ai/types";

let client: GoogleGenAI | null = null;
function getClient() {
  client ??= new GoogleGenAI({ apiKey: env.gemini.apiKey, ...(process.env.GEMINI_BASE_URL ? { httpOptions: { baseUrl: process.env.GEMINI_BASE_URL } } : {}) });
  return client;
}

function toContents(req: GenerateRequest): Content[] {
  return req.turns.map((t) => ({
    role: t.role === "assistant" ? "model" : "user",
    parts: t.parts.map((p): Part => (p.type === "text" ? { text: p.text } : { inlineData: { mimeType: p.mimeType, data: p.base64 } })),
  }));
}

export const geminiAdapter: ProviderAdapter = {
  id: "GEMINI",
  label: "Gemini",
  vendor: "Google",
  vision: true,
  isConfigured: () => Boolean(env.gemini.apiKey),
  model: () => env.gemini.model,
  async *stream(req): AsyncGenerator<StreamEvent> {
    try {
      const stream = await getClient().models.generateContentStream({
        model: req.model,
        contents: toContents(req),
        config: {
          systemInstruction: req.system,
          maxOutputTokens: req.maxOutputTokens,
          ...(req.temperature !== undefined ? { temperature: req.temperature } : {}),
          abortSignal: req.signal,
        },
      });
      let inputTokens = 0;
      let outputTokens = 0;
      for await (const chunk of stream) {
        const text = chunk.text;
        if (text) yield { type: "text", text };
        const u = chunk.usageMetadata;
        if (u) {
          inputTokens = u.promptTokenCount ?? inputTokens;
          outputTokens = (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0) || outputTokens;
        }
      }
      yield { type: "usage", inputTokens, outputTokens };
    } catch (err) {
      if (req.signal?.aborted) throw err;
      const status = typeof err === "object" && err && "status" in err ? Number((err as { status: unknown }).status) : undefined;
      const code = status === 429 ? "rate_limited" : status === 401 || status === 403 ? "auth_failed" : "provider_error";
      throw new ProviderError("GEMINI", code, err instanceof Error ? err.message : String(err), status);
    }
  },
};
