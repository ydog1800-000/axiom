export type ProviderId = "OPENAI" | "GEMINI" | "ANTHROPIC" | "MOCK";

export type ChatPart = { type: "text"; text: string } | { type: "image"; mimeType: string; base64: string };
export type ChatTurn = { role: "user" | "assistant"; parts: ChatPart[] };

export type GenerateRequest = {
  model: string;
  system: string;
  turns: ChatTurn[];
  maxOutputTokens: number;
  temperature?: number;
  signal?: AbortSignal;
};

export type StreamEvent =
  | { type: "text"; text: string }
  | { type: "usage"; inputTokens: number; outputTokens: number };

export interface ProviderAdapter {
  id: ProviderId;
  label: string; // shown in the UI
  vendor: string;
  vision: boolean;
  isConfigured(): boolean;
  model(): string;
  stream(req: GenerateRequest): AsyncGenerator<StreamEvent>;
}

export class ProviderError extends Error {
  constructor(public provider: ProviderId, public code: string, message: string, public status?: number) {
    super(message);
  }
}

/** Collect a stream into a single result (used for background tasks). */
export async function complete(adapter: ProviderAdapter, req: GenerateRequest) {
  let text = "";
  let usage = { inputTokens: 0, outputTokens: 0 };
  for await (const ev of adapter.stream(req)) {
    if (ev.type === "text") text += ev.text;
    else usage = { inputTokens: ev.inputTokens, outputTokens: ev.outputTokens };
  }
  return { text, usage };
}
