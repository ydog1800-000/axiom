/** Weekly reset boundaries. Pure functions so they can be unit-tested. */

export type ResetSchedule = { dayOfWeek: number; hourUtc: number };

/** The most recent reset boundary at or before `now`. */
export function currentPeriodStart(now: Date, s: ResetSchedule): Date {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), s.hourUtc, 0, 0, 0));
  const diff = (d.getUTCDay() - s.dayOfWeek + 7) % 7;
  d.setUTCDate(d.getUTCDate() - diff);
  if (d.getTime() > now.getTime()) d.setUTCDate(d.getUTCDate() - 7);
  return d;
}

export function nextResetAfter(now: Date, s: ResetSchedule): Date {
  const start = currentPeriodStart(now, s);
  return new Date(start.getTime() + 7 * 24 * 60 * 60 * 1000);
}
