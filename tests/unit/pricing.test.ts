import { describe, expect, it } from "vitest";
import { computeCost, planReservation } from "@/lib/credits/pricing";
import { currentPeriodStart, nextResetAfter } from "@/lib/credits/schedule";

const c = { base: 1, per1kInput: 0.5, per1kOutput: 1.5, perImage: 2 };

describe("computeCost", () => {
  it("adds base, token and image costs and rounds up", () => {
    expect(computeCost(c, { inputTokens: 1000, outputTokens: 1000, images: 1 })).toBe(5); // 1 + .5 + 1.5 + 2
    expect(computeCost(c, { inputTokens: 100, outputTokens: 100, images: 0 })).toBe(2); // 1.2 → 2
  });
  it("never charges less than 1", () => {
    expect(computeCost({ base: 0, per1kInput: 0, per1kOutput: 0, perImage: 0 }, { inputTokens: 0, outputTokens: 0, images: 0 })).toBe(1);
  });
});

describe("planReservation", () => {
  it("reserves the full worst-case cost when affordable", () => {
    const p = planReservation(c, { estInputTokens: 1000, images: 0, available: 100, maxOutputTokens: 2000 });
    expect(p).toEqual({ reserve: computeCost(c, { inputTokens: 1000, outputTokens: 2000, images: 0 }), maxOutputTokens: 2000 });
  });
  it("caps output tokens to what the user can afford", () => {
    const p = planReservation(c, { estInputTokens: 1000, images: 0, available: 3, maxOutputTokens: 2000 });
    expect(p).not.toBeNull();
    expect(p!.reserve).toBeLessThanOrEqual(3);
    expect(p!.maxOutputTokens).toBeLessThan(2000);
    expect(p!.maxOutputTokens).toBeGreaterThanOrEqual(256);
  });
  it("rejects when even a short answer is unaffordable", () => {
    expect(planReservation(c, { estInputTokens: 1000, images: 1, available: 3, maxOutputTokens: 2000 })).toBeNull();
    expect(planReservation(c, { estInputTokens: 10, images: 0, available: 0, maxOutputTokens: 2000 })).toBeNull();
  });
});

describe("weekly schedule", () => {
  const monday0 = { dayOfWeek: 1, hourUtc: 0 };
  it("finds the most recent boundary", () => {
    // 2026-12-15 is a Tuesday
    expect(currentPeriodStart(new Date("2026-12-15T10:00:00Z"), monday0).toISOString()).toBe("2026-12-14T00:00:00.000Z");
    expect(nextResetAfter(new Date("2026-12-15T10:00:00Z"), monday0).toISOString()).toBe("2026-12-21T00:00:00.000Z");
  });
  it("treats the exact boundary as the start of a new period", () => {
    expect(currentPeriodStart(new Date("2026-12-14T00:00:00Z"), monday0).toISOString()).toBe("2026-12-14T00:00:00.000Z");
  });
  it("handles a reset later in the same day", () => {
    const s = { dayOfWeek: 2, hourUtc: 18 }; // Tuesday 18:00
    expect(currentPeriodStart(new Date("2026-12-15T10:00:00Z"), s).toISOString()).toBe("2026-12-08T18:00:00.000Z");
    expect(nextResetAfter(new Date("2026-12-15T10:00:00Z"), s).toISOString()).toBe("2026-12-15T18:00:00.000Z");
  });
});
