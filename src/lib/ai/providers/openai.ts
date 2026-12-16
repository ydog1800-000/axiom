import "server-only";
import OpenAI from "openai";
import type { ChatCompletionMessageParam, ChatCompletionContentPart } from "openai/resources/chat/completions";
import { env } from "@/lib/env";
import { ProviderError, type GenerateRequest, type ProviderAdapter, type StreamEvent } from "@/lib/ai/types";

let client: OpenAI | null = null;
function getClient() {
  client ??= new OpenAI({ apiKey: env.openai.apiKey, maxRetries: 2, timeout: 120_000 });
  return client;
}

function toMessages(req: GenerateRequest): ChatCompletionMessageParam[] {
  const out: ChatCompletionMessageParam[] = [{ role: "system", content: req.system }];
  for (const t of req.turns) {
    if (t.role === "assistant") {
      out.push({ role: "assistant", content: t.parts.map((p) => (p.type === "text" ? p.text : "")).join("") });
    } else {
      const content: ChatCompletionContentPart[] = t.parts.map((p) =>
        p.type === "text"
          ? { type: "text", text: p.text }
          : { type: "image_url", image_url: { url: `data:${p.mimeType};base64,${p.base64}`, detail: "auto" } },
      );
      out.push({ role: "user", content });
    }
  }
  return out;
}

export const openaiAdapter: ProviderAdapter = {
  id: "OPENAI",
  label: "ChatGPT",
  vendor: "OpenAI",
  vision: true,
  isConfigured: () => Boolean(env.openai.apiKey),
  model: () => env.openai.model,
  async *stream(req): AsyncGenerator<StreamEvent> {
    try {
      const stream = await getClient().chat.completions.create(
        {
          model: req.model,
          messages: toMessages(req),
          max_completion_tokens: req.maxOutputTokens,
          ...(req.temperature !== undefined ? { temperature: req.temperature } : {}),
          stream: true,
          stream_options: { include_usage: true },
        },
        { signal: req.signal },
      );
      for await (const chunk of stream) {
        const delta = chunk.choices[0]?.delta?.content;
        if (delta) yield { type: "text", text: delta };
        if (chunk.usage) yield { type: "usage", inputTokens: chunk.usage.prompt_tokens, outputTokens: chunk.usage.completion_tokens };
      }
    } catch (err) {
      throw mapError(err);
    }
  },
};

function mapError(err: unknown): Error {
  if (err instanceof OpenAI.APIUserAbortError) return err;
  if (err instanceof OpenAI.APIError) {
    const code = err.status === 429 ? "rate_limited" : err.status === 401 ? "auth_failed" : "provider_error";
    return new ProviderError("OPENAI", code, err.message, err.status);
  }
  return new ProviderError("OPENAI", "provider_error", err instanceof Error ? err.message : String(err));
}
