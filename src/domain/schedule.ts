import { z } from "zod";

/** All six cities are in India, and India never changes its clocks. */
const INDIA_OFFSET_MS = 5.5 * 60 * 60_000;
const DAY_MS = 24 * 60 * 60_000;

export const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
export const DAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
export type DayKey = (typeof DAY_KEYS)[number];

/** Vercel's timer looks every 15 minutes and can itself be 15 minutes late. */
export const WINDOW_MINUTES = 30;
/** Nobody wants breakfast at noon, so a run this late orders nothing. */
export const TOO_LATE_MS = 2 * 60 * 60_000;
const MAX_DAYS_AHEAD = 30;

export const whenInput = z
  .object({
    time: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use 24-hour time, such as 08:00")
      .describe("India time, 24-hour, such as 08:00 or 19:30"),
    date: z.iso.date().optional().describe("For one order on one day: YYYY-MM-DD"),
    days: z
      .array(z.enum(DAY_KEYS))
      .min(1)
      .max(7)
      .optional()
      .describe("To repeat every week on these days. All seven for daily"),
  })
  .refine(({ date, days }) => (date === undefined) !== (days === undefined), {
    message: "Give either a date for one order, or days to repeat",
  });
export type When = z.output<typeof whenInput>;

/** The same moment, with the UTC fields holding India's date and time. */
const inIndia = (at: Date) => new Date(at.getTime() + INDIA_OFFSET_MS);
export const indiaDate = (at: Date) => inIndia(at).toISOString().slice(0, 10);
export const indiaTime = (at: Date) => inIndia(at).toISOString().slice(11, 16);
const momentOf = (date: string, time: string) =>
  new Date(Date.parse(`${date}T${time}:00Z`) - INDIA_OFFSET_MS);

/** The first planned moment after `after`, or null when there is none left. */
export function nextRun({ time, date, days }: When, after: Date): Date | null {
  if (date !== undefined) {
    const at = momentOf(date, time);
    return at > after ? at : null;
  }
  for (let i = 0; i <= 7; i++) {
    const day = new Date(after.getTime() + i * DAY_MS);
    const at = momentOf(indiaDate(day), time);
    if (at > after && days?.includes(DAY_KEYS[inIndia(at).getUTCDay()])) return at;
  }
  return null;
}

export const isTooFarAhead = (at: Date, now: Date) =>
  at.getTime() - now.getTime() > MAX_DAYS_AHEAD * DAY_MS;

function clock(minutes: number) {
  const hour = Math.floor(minutes / 60) % 24;
  const minute = String(minutes % 60).padStart(2, "0");
  return `${hour % 12 || 12}:${minute} ${hour < 12 ? "AM" : "PM"}`;
}

/** The timer is not exact, so people always see a window. */
export function windowText(time: string) {
  const [hour, minute] = time.split(":").map(Number);
  const start = hour * 60 + minute;
  return `ordered between ${clock(start)} and ${clock(start + WINDOW_MINUTES)}`;
}

export function daysText({ date, days }: Pick<When, "date" | "days">) {
  if (date !== undefined) {
    return new Intl.DateTimeFormat("en-IN", {
      weekday: "long",
      day: "numeric",
      month: "long",
      timeZone: "UTC",
    }).format(new Date(`${date}T00:00:00Z`));
  }
  const chosen = DAY_KEYS.flatMap((key, i) => (days?.includes(key) ? [DAY_NAMES[i]] : []));
  return chosen.length === 7 ? "Every day" : `Every ${chosen.join(", ")}`;
}

/** For an assistant that has to turn "tomorrow at 8" into a date. */
export function nowInIndia(now = new Date()) {
  const day = DAY_NAMES[inIndia(now).getUTCDay()];
  return `${day} ${indiaDate(now)}, ${indiaTime(now)} in India`;
}
