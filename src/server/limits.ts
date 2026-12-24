import { createHash } from "node:crypto";
import { and, asc, eq, gt, inArray, lte } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db/client";
import { guestUsage } from "@/db/schema";
import type { AuthUser } from "./auth";
import { HttpError } from "./http";

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

type Limit = { counter: string; max: number; windowMs: number };

/** The counted rows are kept in `guest_usage`, for a day at most. */
async function removeOldRows() {
  await getDb()
    .delete(guestUsage)
    .where(lte(guestUsage.createdAt, new Date(Date.now() - DAY_MS)));
}

/**
 * Counts one use against every limit, or returns how many seconds to wait. The
 * use is saved before counting, so requests sent at the same moment see each
 * other. A refused use is taken back, so trying again does not extend the wait.
 */
async function countUse(limits: Limit[]): Promise<number | null> {
  const db = getDb();
  const saved = await db
    .insert(guestUsage)
    .values(limits.map(({ counter }) => ({ counter })))
    .returning({ id: guestUsage.id });
  const waits = await Promise.all(
    limits.map(async ({ counter, max, windowMs }) => {
      const since = new Date(Date.now() - windowMs);
      // Counters for one minute get many rows, so theirs go at once.
      if (windowMs === MINUTE_MS) {
        await db
          .delete(guestUsage)
          .where(and(eq(guestUsage.counter, counter), lte(guestUsage.createdAt, since)));
      }
      const uses = await db
        .select({ at: guestUsage.createdAt })
        .from(guestUsage)
        .where(
          and(
            eq(guestUsage.counter, counter),
            gt(guestUsage.createdAt, since),
          ),
        )
        .orderBy(asc(guestUsage.createdAt))
        .limit(max + 1);
      if (uses.length <= max) return 0;
      const free = uses[0].at.getTime() + windowMs - Date.now();
      return Math.max(1, Math.ceil(free / 1000));
    }),
  );
  const wait = Math.max(...waits);
  if (wait === 0) return null;
  await db.delete(guestUsage).where(
    inArray(
      guestUsage.id,
      saved.map(({ id }) => id),
    ),
  );
  return wait;
}

async function countOrRefuse(limits: Limit[], code: string, message: string) {
  const wait = await countUse(limits);
  if (wait !== null) {
    throw new HttpError(429, code, message, { retry_after_seconds: wait });
  }
}

/**
 * All roomy, because a whole office or a judge's test run can share one
 * address. They stop a script, not a person.
 */
const PER_ADDRESS = {
  demo: {
    max: 30,
    windowMs: DAY_MS,
    message: "Too many demos were started from here today. Create an account instead",
  },
  signup: {
    max: 30,
    windowMs: DAY_MS,
    message: "Too many accounts were created from here today. Try again tomorrow",
  },
  login: {
    max: 100,
    windowMs: 15 * MINUTE_MS,
    message: "Too many logins from here. Try again in 15 minutes",
  },
  group_join: {
    max: 60,
    windowMs: HOUR_MS,
    message: "Too many people joined group orders from here. Try again later",
  },
  group_view: {
    max: 600,
    windowMs: HOUR_MS,
    message: "Too many requests from here. Try again later",
  },
  eval_token: {
    max: 600,
    windowMs: HOUR_MS,
    message: "Too many test tokens were made from here. Try again later",
  },
};

/** Call before doing the work, so a refused request costs next to nothing. */
export async function limitByAddress(request: Request, action: keyof typeof PER_ADDRESS) {
  // Vercel sets this header itself, so a visitor cannot fake it. It is missing
  // only on your own computer.
  const address = request.headers.get("x-forwarded-for");
  if (!address) return;
  await removeOldRows();
  const { message, ...limit } = PER_ADDRESS[action];
  const hash = createHash("sha256").update(address).digest("hex");
  await countOrRefuse([{ counter: `${action}:${hash}`, ...limit }], `too_many_${action}s`, message);
}

const fromEnv = (name: string, fallback: number) =>
  z.coerce.number().int().positive().parse(process.env[name] || fallback);

const MESSAGES_PER_GUEST = 30;
/** Faster than anyone reads Genie's answers. */
const MESSAGES_PER_MINUTE = 10;

/**
 * Call before a request that uses the model, because those cost money. There is
 * a limit for each person, and one for everybody together, so many accounts
 * cannot add up to a large bill. Guests share a smaller one of their own, so
 * they cannot use up what people with an account have.
 */
export async function countGenieMessage(user: AuthUser) {
  await removeOldRows();
  const isGuest = user.email === null;
  const [mine, everyone] = isGuest
    ? [MESSAGES_PER_GUEST, fromEnv("GUEST_MESSAGES_PER_DAY", 100)]
    : [fromEnv("USER_MESSAGES_PER_DAY", 100), fromEnv("ALL_MESSAGES_PER_DAY", 1000)];
  await countOrRefuse(
    [{ counter: `genie-minute:${user.id}`, max: MESSAGES_PER_MINUTE, windowMs: MINUTE_MS }],
    "too_fast",
    "That was a lot of messages in one minute. Wait a moment and try again",
  );
  await countOrRefuse(
    [
      { counter: `genie:${user.id}`, max: mine, windowMs: DAY_MS },
      { counter: isGuest ? "genie" : "genie:accounts", max: everyone, windowMs: DAY_MS },
    ],
    isGuest ? "guest_limit" : "message_limit",
    isGuest
      ? "The demo has no Genie messages left for today. You can still order from Restaurants, or create an account to keep chatting"
      : "Genie has reached today's message limit. You can still order from Restaurants",
  );
}

/** An assistant makes about 10 calls for an order, so only a loop gets here. */
const CALLS_PER_MINUTE = 300;

/** The seconds to wait, or null when the call may go on. */
export const countMcpCall = (userId: string) =>
  countUse([{ counter: `mcp:${userId}`, max: CALLS_PER_MINUTE, windowMs: MINUTE_MS }]);

/** Search, cart, orders and everything else on the website, for one person. */
export const countWebRequest = (userId: string) =>
  countOrRefuse(
    [{ counter: `web:${userId}`, max: 240, windowMs: MINUTE_MS }],
    "too_many_requests",
    "Too many requests. Try again in a minute",
  );

/** Each open page needs one stream, and a new one every few minutes. */
export const countOrderStream = (userId: string) =>
  countOrRefuse(
    [{ counter: `stream:${userId}`, max: 30, windowMs: MINUTE_MS }],
    "too_many_streams",
    "Too many open pages. Try again in a minute",
  );
