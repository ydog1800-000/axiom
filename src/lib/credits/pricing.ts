/** Credit pricing. Pure functions so they can be unit-tested. */
import type { ProviderCost } from "@/lib/settings";

export function estimateTokens(text: string): number {
  // ~4 characters per token for English; round up and add per-message overhead.
  return Math.ceil(text.length / 4) + 4;
}

/** Image input is billed by the provider in tokens; we budget a fixed amount per image. */
export const TOKENS_PER_IMAGE_ESTIMATE = 1100;

export function computeCost(c: ProviderCost, usage: { inputTokens: number; outputTokens: number; images: number }): number {
  const raw = c.base + (usage.inputTokens / 1000) * c.per1kInput + (usage.outputTokens / 1000) * c.per1kOutput + usage.images * c.perImage;
  return Math.max(1, Math.ceil(raw - 1e-9));
}

/**
 * Work out how much to reserve up front and how many output tokens the user
 * can afford. Returns null when they cannot afford even a short answer.
 */
export function planReservation(
  c: ProviderCost,
  opts: { estInputTokens: number; images: number; available: number; maxOutputTokens: number; minOutputTokens?: number },
): { reserve: number; maxOutputTokens: number } | null {
  const minOut = opts.minOutputTokens ?? 256;
  const full = computeCost(c, { inputTokens: opts.estInputTokens, outputTokens: opts.maxOutputTokens, images: opts.images });
  if (full <= opts.available) return { reserve: full, maxOutputTokens: opts.maxOutputTokens };
  const fixed = c.base + (opts.estInputTokens / 1000) * c.per1kInput + opts.images * c.perImage;
  const affordableOut = c.per1kOutput > 0 ? Math.floor(((opts.available - fixed) * 1000) / c.per1kOutput) : opts.maxOutputTokens;
  if (affordableOut < minOut) return null;
  const maxOut = Math.min(opts.maxOutputTokens, affordableOut);
  const reserve = computeCost(c, { inputTokens: opts.estInputTokens, outputTokens: maxOut, images: opts.images });
  if (reserve > opts.available) return null;
  return { reserve, maxOutputTokens: maxOut };
}
