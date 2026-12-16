import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import type { MessageParam, ContentBlockParam } from "@anthropic-ai/sdk/resources/messages";
import { env } from "@/lib/env";
import { ProviderError, type GenerateRequest, type ProviderAdapter, type StreamEvent } from "@/lib/ai/types";

let client: Anthropic | null = null;
function getClient() {
  client ??= new Anthropic({ apiKey: env.anthropic.apiKey, maxRetries: 2, timeout: 120_000 });
  return client;
}

type ImageMime = "image/jpeg" | "image/png" | "image/gif" | "image/webp";

function toMessages(req: GenerateRequest): MessageParam[] {
  return req.turns.map((t) => {
    if (t.role === "assistant") {
      return { role: "assistant", content: t.parts.map((p) => (p.type === "text" ? p.text : "")).join("") || "…" };
    }
    const content: ContentBlockParam[] = t.parts.map((p) =>
      p.type === "text"
        ? { type: "text", text: p.text }
        : { type: "image", source: { type: "base64", media_type: p.mimeType as ImageMime, data: p.base64 } },
    );
    return { role: "user", content };
  });
}

export const anthropicAdapter: ProviderAdapter = {
  id: "ANTHROPIC",
  label: "Claude",
  vendor: "Anthropic",
  vision: true,
  isConfigured: () => Boolean(env.anthropic.apiKey),
  model: () => env.anthropic.model,
  async *stream(req): AsyncGenerator<StreamEvent> {
    try {
      const stream = getClient().messages.stream(
        {
          model: req.model,
          system: req.system,
          messages: toMessages(req),
          max_tokens: req.maxOutputTokens,
          ...(req.temperature !== undefined ? { temperature: req.temperature } : {}),
        },
        { signal: req.signal },
      );
      let inputTokens = 0;
      let outputTokens = 0;
      for await (const ev of stream) {
        if (ev.type === "message_start") {
          inputTokens = ev.message.usage.input_tokens + (ev.message.usage.cache_read_input_tokens ?? 0) + (ev.message.usage.cache_creation_input_tokens ?? 0);
          outputTokens = ev.message.usage.output_tokens;
        } else if (ev.type === "content_block_delta" && ev.delta.type === "text_delta") {
          yield { type: "text", text: ev.delta.text };
        } else if (ev.type === "message_delta") {
          outputTokens = ev.usage.output_tokens;
        }
      }
      yield { type: "usage", inputTokens, outputTokens };
    } catch (err) {
      throw mapError(err);
    }
  },
};

function mapError(err: unknown): Error {
  if (err instanceof Anthropic.APIUserAbortError) return err;
  if (err instanceof Anthropic.APIError) {
    const code = err.status === 429 ? "rate_limited" : err.status === 401 ? "auth_failed" : "provider_error";
    return new ProviderError("ANTHROPIC", code, err.message, err.status);
  }
  return new ProviderError("ANTHROPIC", "provider_error", err instanceof Error ? err.message : String(err));
}
