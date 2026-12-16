import "server-only";
import type { ProviderAdapter, ProviderId } from "@/lib/ai/types";
import { openaiAdapter } from "@/lib/ai/providers/openai";
import { geminiAdapter } from "@/lib/ai/providers/gemini";
import { anthropicAdapter } from "@/lib/ai/providers/anthropic";
import { mockAdapter } from "@/lib/ai/providers/mock";
import { env } from "@/lib/env";

const ALL: ProviderAdapter[] = [openaiAdapter, geminiAdapter, anthropicAdapter, mockAdapter];

export function getAdapter(id: ProviderId): ProviderAdapter | undefined {
  return ALL.find((a) => a.id === id);
}

export type ProviderInfo = { id: ProviderId; label: string; vendor: string; model: string; available: boolean; vision: boolean; reason?: string };

/** Real availability, based on which API keys are configured on the server. */
export function listProviders(): ProviderInfo[] {
  return ALL.filter((a) => a.id !== "MOCK" || a.isConfigured()).map((a) => ({
    id: a.id,
    label: a.label,
    vendor: a.vendor,
    model: a.model(),
    vision: a.vision,
    available: a.isConfigured(),
    reason: a.isConfigured() ? undefined : `Not configured — ${a.id}_API_KEY is missing on the server`,
  }));
}

/** Provider used for background memory extraction. */
export function memoryAdapter(): ProviderAdapter | undefined {
  const pref = env.memoryProvider.toUpperCase() as ProviderId;
  const preferred = ALL.find((a) => a.id === pref && a.isConfigured());
  return preferred ?? ALL.find((a) => a.id !== "MOCK" && a.isConfigured()) ?? (mockAdapter.isConfigured() ? mockAdapter : undefined);
}
