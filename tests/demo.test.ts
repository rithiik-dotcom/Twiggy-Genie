import { afterEach, beforeAll, expect, test, vi } from "vitest";
import { POST as startDemo } from "@/app/api/auth/demo/route";
import { GET as getCart, POST as addDish } from "@/app/api/cart/route";
import { POST as createToken } from "@/app/api/mcp-token/route";
import { GET as getProfile } from "@/app/api/profile/route";
import { getDb } from "@/db/client";
import { guestUsage } from "@/db/schema";
import { seed } from "@/db/seed";
import { mcpTokenExpiry } from "@/server/auth";
import { countGenieMessage } from "@/server/limits";
import { request, sessionCookie } from "./helpers";

beforeAll(async () => {
  await seed(getDb());
});
afterEach(async () => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  await getDb().delete(guestUsage);
});

async function demo(ip = "203.0.113.1") {
  const start = request("POST");
  start.headers.set("x-forwarded-for", ip);
  const response = await startDemo(start);
  return { status: response.status, cookie: sessionCookie(response) };
}
async function guest() {
  const { cookie } = await demo();
  const { user, profile } = await (await getProfile(request("GET", { cookie }))).json();
  return { cookie, user, profile };
}
const refused = (user: Awaited<ReturnType<typeof guest>>["user"]) =>
  countGenieMessage(user).then(
    () => null,
    (error) => error.code,
  );

test("every visitor gets a separate user with a ready profile", async () => {
  const first = await guest();
  const second = await guest();
  expect(first.user.id).not.toBe(second.user.id);
  expect(first.profile).toMatchObject({ diet: "veg", allergens: ["peanut"], city: "Bengaluru" });

  await addDish(request("POST", { cookie: first.cookie, body: { dish_id: "D0001" } }));
  const other = await (await getCart(request("GET", { cookie: second.cookie }))).json();
  expect(other.items).toEqual([]);
});

test("one address can start 30 demos a day, and others are not affected", async () => {
  for (let i = 0; i < 30; i++) expect((await demo()).status).toBe(201);
  expect((await demo()).status).toBe(429);
  expect((await demo("203.0.113.2")).status).toBe(201);
  const rows = await getDb().select().from(guestUsage);
  expect(JSON.stringify(rows)).not.toContain("203.0.113");
  vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 25 * 60 * 60_000 });
  expect((await demo()).status).toBe(201);
});

test("a guest can send 30 Genie messages, and an account can send more", async () => {
  const { user } = await guest();
  // Spread out, because there is also a limit for one minute.
  const start = Date.now();
  for (let i = 0; i < 30; i++) {
    vi.useFakeTimers({ toFake: ["Date"], now: start + i * 10_000 });
    expect(await refused(user)).toBeNull();
  }
  vi.useFakeTimers({ toFake: ["Date"], now: start + 10 * 60_000 });
  expect(await refused(user)).toBe("guest_limit");
  expect(await refused((await guest()).user)).toBeNull();
  expect(await refused({ ...user, email: "asha@example.com" })).toBeNull();
});

test("all guests together share one daily limit", async () => {
  vi.stubEnv("GUEST_MESSAGES_PER_DAY", "2");
  expect(await refused((await guest()).user)).toBeNull();
  expect(await refused((await guest()).user)).toBeNull();
  expect(await refused((await guest()).user)).toBe("guest_limit");
});

test("the connect page can tell that a token already exists", async () => {
  const { user, cookie } = await guest();
  expect(await mcpTokenExpiry(user.id)).toBeNull();
  const { expires_at } = await (await createToken(request("POST", { cookie }))).json();
  expect((await mcpTokenExpiry(user.id))?.toISOString()).toBe(expires_at);
});
