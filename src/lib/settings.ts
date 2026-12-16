import "server-only";
import { z } from "zod";
import { prisma } from "@/lib/db";

const rate = z.number().min(0).max(10_000);

export const providerCostSchema = z.object({
  base: rate, // flat credits per request
  per1kInput: rate, // credits per 1,000 input tokens
  per1kOutput: rate, // credits per 1,000 output tokens
  perImage: rate, // credits per attached image
});
export type ProviderCost = z.infer<typeof providerCostSchema>;

export const settingsSchema = z.object({
  creditCosts: z.object({
    OPENAI: providerCostSchema,
    GEMINI: providerCostSchema,
    ANTHROPIC: providerCostSchema,
    MOCK: providerCostSchema,
  }),
  weeklyReset: z.object({
    dayOfWeek: z.number().int().min(0).max(6), // 0 = Sunday
    hourUtc: z.number().int().min(0).max(23),
  }),
  limits: z.object({
    maxOutputTokens: z.number().int().min(256).max(32_000),
    requestsPerMinute: z.number().int().min(1).max(600),
    maxImagesPerMessage: z.number().int().min(1).max(8),
    maxMessageChars: z.number().int().min(500).max(100_000),
  }),
  memory: z.object({
    enabled: z.boolean(),
    modelExtraction: z.boolean(),
    maxInContext: z.number().int().min(1).max(50),
  }),
});
export type AppSettings = z.infer<typeof settingsSchema>;

export const DEFAULT_SETTINGS: AppSettings = {
  creditCosts: {
    OPENAI: { base: 1, per1kInput: 0.5, per1kOutput: 1.5, perImage: 2 },
    GEMINI: { base: 1, per1kInput: 0.3, per1kOutput: 1, perImage: 1 },
    ANTHROPIC: { base: 1, per1kInput: 0.6, per1kOutput: 2, perImage: 2 },
    MOCK: { base: 1, per1kInput: 0.5, per1kOutput: 1.5, perImage: 1 },
  },
  weeklyReset: { dayOfWeek: 1, hourUtc: 0 },
  limits: { maxOutputTokens: 2048, requestsPerMinute: 20, maxImagesPerMessage: 4, maxMessageChars: 20_000 },
  memory: { enabled: true, modelExtraction: true, maxInContext: 12 },
};

const KEY = "app";
let cache: { at: number; value: AppSettings } | null = null;

export async function getSettings(): Promise<AppSettings> {
  if (cache && Date.now() - cache.at < 10_000) return cache.value;
  const row = await prisma.appSetting.findUnique({ where: { key: KEY } });
  let value = DEFAULT_SETTINGS;
  if (row) {
    const merged = deepMerge(DEFAULT_SETTINGS, row.value as Record<string, unknown>);
    const parsed = settingsSchema.safeParse(merged);
    if (parsed.success) value = parsed.data;
  }
  cache = { at: Date.now(), value };
  return value;
}

export async function saveSettings(next: AppSettings) {
  const value = settingsSchema.parse(next);
  await prisma.appSetting.upsert({ where: { key: KEY }, create: { key: KEY, value }, update: { value } });
  cache = { at: Date.now(), value };
  return value;
}

function deepMerge<T>(base: T, patch: Record<string, unknown>): T {
  if (typeof base !== "object" || base === null) return (patch as T) ?? base;
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const [k, v] of Object.entries(patch ?? {})) {
    const b = (base as Record<string, unknown>)[k];
    out[k] = b && typeof b === "object" && v && typeof v === "object" && !Array.isArray(v) ? deepMerge(b, v as Record<string, unknown>) : v;
  }
  return out as T;
}
