import { createHash } from "node:crypto";
import { and, count, eq, gt, lte } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db/client";
import { guestUsage } from "@/db/schema";
import type { AuthUser } from "./auth";
import { HttpError } from "./http";

const DAY_MS = 24 * 60 * 60 * 1000;
/** Roomy, because a whole office can share one address. */
const DEMOS_PER_ADDRESS = 30;
const MESSAGES_PER_GUEST = 30;
const EVERY_GUEST = "genie";

/**
 * All guests together, so the demo cannot use up the model's daily limit. A
 * message takes about 3 model requests, and Gemini's free limit is 500 a day.
 */
const messagesPerDay = () =>
  z.coerce.number().int().positive().parse(process.env.GUEST_MESSAGES_PER_DAY || 100);

const COUNTERS = {
  address: (ip: string) =>
    `demo:${createHash("sha256").update(ip).digest("hex")}`,
  guest: (userId: string) => `genie:${userId}`,
};

/** How often something happened in the last 24 hours. */
async function used(counter: string) {
  const [row] = await getDb()
    .select({ total: count() })
    .from(guestUsage)
    .where(
      and(
        eq(guestUsage.counter, counter),
        gt(guestUsage.createdAt, new Date(Date.now() - DAY_MS)),
      ),
    );
  return row.total;
}

async function record(...counters: string[]) {
  const db = getDb();
  await db
    .delete(guestUsage)
    .where(lte(guestUsage.createdAt, new Date(Date.now() - DAY_MS)));
  await db.insert(guestUsage).values(counters.map((counter) => ({ counter })));
}

/** Call before creating a demo user. */
export async function countDemoStart(request: Request) {
  // Vercel sets this header itself, so a visitor cannot fake it.
  const ip = request.headers.get("x-forwarded-for") ?? "unknown";
  const counter = COUNTERS.address(ip);
  if ((await used(counter)) >= DEMOS_PER_ADDRESS) {
    throw new HttpError(
      429,
      "too_many_demos",
      "Too many demos were started from here today. Create an account instead",
    );
  }
  await record(counter);
}

/**
 * Call before a request that uses the model. People with an account are not
 * counted. Guests are, and can still order from the menus after the limit.
 */
export async function countGuestMessage(user: AuthUser) {
  if (user.email !== null) return;
  const own = COUNTERS.guest(user.id);
  const [mine, everyone] = await Promise.all([used(own), used(EVERY_GUEST)]);
  if (mine >= MESSAGES_PER_GUEST || everyone >= messagesPerDay()) {
    throw new HttpError(
      429,
      "guest_limit",
      "The demo has no Genie messages left for today. You can still order from Restaurants, or create an account to keep chatting",
    );
  }
  await record(own, EVERY_GUEST);
}
