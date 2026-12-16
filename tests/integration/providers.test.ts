/**
 * Contract tests for the three official-SDK adapters. A local HTTP server
 * impersonates each vendor's streaming endpoint, so we verify (a) the request
 * our code builds (system prompt, images, token limit, model) and (b) that
 * streamed text and token usage are parsed correctly by the official SDKs.
 * Real network calls are NOT made here.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import type { GenerateRequest } from "@/lib/ai/types";

type Captured = { url: string; headers: http.IncomingHttpHeaders; body: any }; // eslint-disable-line @typescript-eslint/no-explicit-any
const captured: Captured[] = [];
let server: http.Server;
let base = "";

const sse = (res: http.ServerResponse, events: (string | object)[]) => {
  res.writeHead(200, { "Content-Type": "text/event-stream" });
  for (const e of events) res.write(typeof e === "string" ? e : `data: ${JSON.stringify(e)}\n\n`);
  res.end();
};

beforeAll(async () => {
  server = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      captured.push({ url: req.url!, headers: req.headers, body: raw ? JSON.parse(raw) : null });
      if (req.url!.includes("/chat/completions")) {
        return sse(res, [
          { id: "1", object: "chat.completion.chunk", created: 1, model: "gpt-test", choices: [{ index: 0, delta: { role: "assistant", content: "Hello" }, finish_reason: null }] },
          { id: "1", object: "chat.completion.chunk", created: 1, model: "gpt-test", choices: [{ index: 0, delta: { content: " Alex" }, finish_reason: "stop" }] },
          { id: "1", object: "chat.completion.chunk", created: 1, model: "gpt-test", choices: [], usage: { prompt_tokens: 42, completion_tokens: 7, total_tokens: 49 } },
          "data: [DONE]\n\n",
        ]);
      }
      if (req.url!.includes("/v1/messages")) {
        const ev = (type: string, data: object) => `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`;
        return sse(res, [
          ev("message_start", { message: { id: "m", type: "message", role: "assistant", model: "claude-test", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 55, output_tokens: 1 } } }),
          ev("content_block_start", { index: 0, content_block: { type: "text", text: "" } }),
          ev("content_block_delta", { index: 0, delta: { type: "text_delta", text: "Hi" } }),
          ev("content_block_delta", { index: 0, delta: { type: "text_delta", text: " there" } }),
          ev("content_block_stop", { index: 0 }),
          ev("message_delta", { delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 9 } }),
          ev("message_stop", {}),
        ]);
      }
      if (req.url!.includes(":streamGenerateContent")) {
        return sse(res, [
          { candidates: [{ content: { role: "model", parts: [{ text: "Bon" }] }, index: 0 }] },
          { candidates: [{ content: { role: "model", parts: [{ text: "jour" }] }, finishReason: "STOP", index: 0 }], usageMetadata: { promptTokenCount: 33, candidatesTokenCount: 4, totalTokenCount: 37 } },
        ]);
      }
      res.writeHead(404).end();
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  process.env.OPENAI_API_KEY = "sk-test";
  process.env.OPENAI_BASE_URL = `${base}/v1`;
  process.env.ANTHROPIC_API_KEY = "sk-ant-test";
  process.env.ANTHROPIC_BASE_URL = base;
  process.env.GEMINI_API_KEY = "g-test";
  process.env.GEMINI_BASE_URL = base;
});

afterAll(() => server.close());

const req = (model: string): GenerateRequest => ({
  model,
  system: "SYSTEM PROMPT",
  maxOutputTokens: 321,
  turns: [
    { role: "user", parts: [{ type: "text", text: "earlier" }] },
    { role: "assistant", parts: [{ type: "text", text: "reply" }] },
    { role: "user", parts: [{ type: "image", mimeType: "image/png", base64: "iVBORw0KGgo=" }, { type: "text", text: "What is this?" }] },
  ],
});

async function collect(gen: AsyncGenerator<{ type: string; text?: string; inputTokens?: number; outputTokens?: number }>) {
  let text = "";
  let usage: { inputTokens?: number; outputTokens?: number } = {};
  for await (const e of gen) {
    if (e.type === "text") text += e.text;
    else usage = { inputTokens: e.inputTokens, outputTokens: e.outputTokens };
  }
  return { text, usage };
}

describe("provider adapters (official SDKs against a local fake API)", () => {
  it("OpenAI: builds chat.completions request with image_url and parses stream + usage", async () => {
    const { openaiAdapter } = await import("@/lib/ai/providers/openai");
    expect(openaiAdapter.isConfigured()).toBe(true);
    const out = await collect(openaiAdapter.stream(req("gpt-test")));
    expect(out).toEqual({ text: "Hello Alex", usage: { inputTokens: 42, outputTokens: 7 } });
    const c = captured.find((x) => x.url.includes("chat/completions"))!;
    expect(c.headers.authorization).toBe("Bearer sk-test");
    expect(c.body.model).toBe("gpt-test");
    expect(c.body.max_completion_tokens).toBe(321);
    expect(c.body.stream_options).toEqual({ include_usage: true });
    expect(c.body.messages[0]).toEqual({ role: "system", content: "SYSTEM PROMPT" });
    expect(c.body.messages[3].content[0]).toEqual({ type: "image_url", image_url: { url: "data:image/png;base64,iVBORw0KGgo=", detail: "auto" } });
  });

  it("Anthropic: builds messages request with base64 image and parses stream + usage", async () => {
    const { anthropicAdapter } = await import("@/lib/ai/providers/anthropic");
    const out = await collect(anthropicAdapter.stream(req("claude-test")));
    expect(out).toEqual({ text: "Hi there", usage: { inputTokens: 55, outputTokens: 9 } });
    const c = captured.find((x) => x.url.includes("/v1/messages"))!;
    // The current SDK authenticates with a bearer token; older versions used x-api-key.
    expect(c.headers.authorization ?? `Bearer ${c.headers["x-api-key"]}`).toBe("Bearer sk-ant-test");
    expect(c.body.system).toBe("SYSTEM PROMPT");
    expect(c.body.max_tokens).toBe(321);
    expect(c.body.stream).toBe(true);
    expect(c.body.messages[2].content[0]).toEqual({ type: "image", source: { type: "base64", media_type: "image/png", data: "iVBORw0KGgo=" } });
  });

  it("Gemini: builds generateContent request with inlineData and parses stream + usage", async () => {
    const { geminiAdapter } = await import("@/lib/ai/providers/gemini");
    const out = await collect(geminiAdapter.stream(req("gemini-test")));
    expect(out).toEqual({ text: "Bonjour", usage: { inputTokens: 33, outputTokens: 4 } });
    const c = captured.find((x) => x.url.includes(":streamGenerateContent"))!;
    expect(c.url).toContain("models/gemini-test:streamGenerateContent");
    expect(c.headers["x-goog-api-key"]).toBe("g-test");
    expect(c.body.systemInstruction.parts[0].text).toBe("SYSTEM PROMPT");
    expect(c.body.generationConfig.maxOutputTokens).toBe(321);
    expect(c.body.contents[1].role).toBe("model");
    expect(c.body.contents[2].parts[0]).toEqual({ inlineData: { mimeType: "image/png", data: "iVBORw0KGgo=" } });
  });
});
