import { eq } from "drizzle-orm";
import { afterEach, beforeAll, expect, test, vi } from "vitest";
import { POST as login } from "@/app/api/auth/login/route";
import { POST as signup } from "@/app/api/auth/signup/route";
import { GET as getCart } from "@/app/api/cart/route";
import { POST as createToken } from "@/app/api/eval/token/route";
import { POST as mcp } from "@/app/mcp/route";
import { getDb } from "@/db/client";
import { guestUsage } from "@/db/schema";
import { seed } from "@/db/seed";
import { countGenieMessage } from "@/server/limits";
import { newUser, request } from "./helpers";

beforeAll(async () => {
  await seed(getDb());
});
afterEach(async () => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  await getDb().delete(guestUsage);
});

const account = (name: string) => ({ id: name, name, email: `${name}@example.com` });
const refusal = (user: Parameters<typeof countGenieMessage>[0]) =>
  countGenieMessage(user).then(
    () => null,
    (error) => error.code as string,
  );
const fill = (counter: string, uses: number) =>
  getDb()
    .insert(guestUsage)
    .values(Array.from({ length: uses }, () => ({ counter })));
function from(ip: string, body: object) {
  const made = request("POST", { body });
  made.headers.set("x-forwarded-for", ip);
  return made;
}

test("an account has its own daily limit, which ends after a day", async () => {
  vi.stubEnv("USER_MESSAGES_PER_DAY", "2");
  expect(await refusal(account("asha"))).toBeNull();
  expect(await refusal(account("asha"))).toBeNull();
  expect(await refusal(account("asha"))).toBe("message_limit");
  expect(await refusal(account("ravi"))).toBeNull();
  vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 25 * 60 * 60_000 });
  expect(await refusal(account("asha"))).toBeNull();
});

test("many accounts together cannot go over the total", async () => {
  vi.stubEnv("ALL_MESSAGES_PER_DAY", "3");
  for (const name of ["a", "b", "c"]) expect(await refusal(account(name))).toBeNull();
  expect(await refusal(account("d"))).toBe("message_limit");
  // Guests have a separate total.
  expect(await refusal({ id: "g", name: "Guest", email: null })).toBeNull();
});

test("messages sent at the same moment cannot slip past the limit", async () => {
  vi.stubEnv("USER_MESSAGES_PER_DAY", "3");
  const answers = await Promise.all(Array.from({ length: 12 }, () => refusal(account("asha"))));
  expect(answers.filter((code) => code === null).length).toBeLessThanOrEqual(3);
});

test("a refused try is not counted, so it does not make the wait longer", async () => {
  vi.stubEnv("USER_MESSAGES_PER_DAY", "1");
  await refusal(account("asha"));
  for (let i = 0; i < 3; i++) expect(await refusal(account("asha"))).toBe("message_limit");
  const rows = await getDb().select().from(guestUsage).where(eq(guestUsage.counter, "genie:asha"));
  expect(rows).toHaveLength(1);
});

test("one address cannot create accounts or test tokens without end", async () => {
  const details = (i: number) => ({
    name: "Asha",
    email: `asha${i}@example.com`,
    password: "long enough",
  });
  for (let i = 0; i < 30; i++) expect((await signup(from("203.0.113.1", details(i)))).status).toBe(201);
  const refused = await signup(from("203.0.113.1", details(30)));
  expect(refused.status).toBe(429);
  expect(Number(refused.headers.get("retry-after"))).toBeGreaterThan(60 * 60);
  expect((await signup(from("203.0.113.2", details(31)))).status).toBe(201);

  // A normal test run makes far fewer than this.
  const profile = { diet: "veg", allergens: [], city: "Pune" };
  for (let i = 0; i < 60; i++) expect((await createToken(from("203.0.113.1", profile))).status).toBe(200);
});

test("one address cannot guess passwords for many emails", async () => {
  const guess = (i: number) => from("203.0.113.9", { email: `user${i}@example.com`, password: "x" });
  expect((await login(guess(0))).status).toBe(401);
  const [{ counter }] = await getDb().select().from(guestUsage);
  await fill(counter, 99);
  expect((await login(guess(1))).status).toBe(429);
});

test("an assistant stuck in a loop is told when to come back", async () => {
  const { token, id } = await newUser();
  const other = await newUser();
  await fill(`mcp:${id}`, 300);
  const list = (bearer: string) =>
    mcp(
      new Request("http://localhost/mcp", {
        method: "POST",
        headers: {
          authorization: `Bearer ${bearer}`,
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
      }),
    );
  const refused = await list(token);
  expect(refused.status).toBe(429);
  expect(Number(refused.headers.get("retry-after"))).toBeGreaterThan(0);
  expect(refused.headers.get("access-control-allow-origin")).toBe("*");
  expect((await list(other.token)).status).toBe(200);
});

test("one person cannot send more than 10 Genie messages a minute", async () => {
  for (let i = 0; i < 10; i++) expect(await refusal(account("asha"))).toBeNull();
  expect(await refusal(account("asha"))).toBe("too_fast");
  expect(await refusal(account("ravi"))).toBeNull();
  vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 61_000 });
  expect(await refusal(account("asha"))).toBeNull();
});

test("the website's own actions are limited for each person", async () => {
  const { token, id } = await newUser();
  const other = await newUser();
  await fill(`web:${id}`, 240);
  const refused = await getCart(request("GET", { token }));
  expect(refused.status).toBe(429);
  expect(Number(refused.headers.get("retry-after"))).toBeGreaterThan(0);
  expect((await getCart(request("GET", { token: other.token }))).status).toBe(200);
});
