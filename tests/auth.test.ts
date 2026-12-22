import { eq } from "drizzle-orm";
import { expect, test } from "vitest";
import { POST as login } from "@/app/api/auth/login/route";
import { POST as logout } from "@/app/api/auth/logout/route";
import { POST as signup } from "@/app/api/auth/signup/route";
import { GET as getProfile, PUT as putProfile } from "@/app/api/profile/route";
import { getDb } from "@/db/client";
import { authTokens, users } from "@/db/schema";
import { request, sessionCookie } from "./helpers";

const password = "correct horse";
const account = (email: string) => ({ name: "Asha", email, password });
const profile = {
  diet: "veg",
  allergens: ["peanuts"],
  city: "Pune",
  address: "12 MG Road",
  budget: 400,
};

async function signUp(email: string) {
  const response = await signup(request("POST", { body: account(email) }));
  expect(response.status).toBe(201);
  return sessionCookie(response);
}

test("sign up, log out, log back in", async () => {
  const cookie = await signUp("Asha@Example.com");
  expect((await getProfile(request("GET", { cookie }))).status).toBe(200);

  await logout(request("POST", { cookie }));
  expect((await getProfile(request("GET", { cookie }))).status).toBe(401);

  const response = await login(
    request("POST", { body: { email: "asha@example.com", password } }),
  );
  expect(response.status).toBe(200);
  expect(response.headers.get("set-cookie")).toMatch(/HttpOnly/i);
});

test("an email can only be used once", async () => {
  await signUp("once@example.com");
  const again = await signup(
    request("POST", { body: account("ONCE@example.com") }),
  );
  expect(again.status).toBe(409);
});

test("passwords and tokens are never stored in plain text", async () => {
  const cookie = await signUp("plain@example.com");
  const [user] = await getDb()
    .select()
    .from(users)
    .where(eq(users.email, "plain@example.com"));
  const [stored] = await getDb()
    .select()
    .from(authTokens)
    .where(eq(authTokens.userId, user.id));
  expect(user.passwordHash).not.toContain(password);
  expect(cookie).not.toContain(stored.tokenHash);
  expect(stored.tokenHash).not.toContain(cookie.split("=")[1]);
});

test("wrong password and unknown email look the same, then lock out", async () => {
  await signUp("lock@example.com");
  const attempt = (email: string, value: string) =>
    login(request("POST", { body: { email, password: value } }));

  const wrong = await attempt("lock@example.com", "wrong");
  const unknown = await attempt("nobody@example.com", "wrong");
  expect(wrong.status).toBe(401);
  expect(await wrong.json()).toEqual(await unknown.json());

  for (let i = 0; i < 9; i++) await attempt("lock@example.com", "wrong");
  expect((await attempt("lock@example.com", password)).status).toBe(429);
});

test("an expired session is rejected", async () => {
  const cookie = await signUp("expired@example.com");
  const [user] = await getDb()
    .select()
    .from(users)
    .where(eq(users.email, "expired@example.com"));
  await getDb()
    .update(authTokens)
    .set({ expiresAt: new Date(Date.now() - 1000) })
    .where(eq(authTokens.userId, user.id));
  expect((await getProfile(request("GET", { cookie }))).status).toBe(401);
});

test("a bad bearer token does not fall back to the cookie", async () => {
  const cookie = await signUp("fallback@example.com");
  const response = await getProfile(
    request("GET", { cookie, token: "twg_wrong" }),
  );
  expect(response.status).toBe(401);
});

test("a session token cannot be used as an MCP bearer token", async () => {
  const cookie = await signUp("kind@example.com");
  const response = await getProfile(
    request("GET", { token: cookie.split("=")[1] }),
  );
  expect(response.status).toBe(401);
});

test("each user only sees their own profile", async () => {
  const first = await signUp("first@example.com");
  const second = await signUp("second@example.com");
  const saved = await putProfile(
    request("PUT", { cookie: first, body: profile }),
  );
  expect((await saved.json()).profile).toMatchObject({
    diet: "veg",
    allergens: ["peanut"],
    city: "Pune",
    budget: 400,
    lat: 18.5204,
  });

  const other = await getProfile(request("GET", { cookie: second }));
  expect((await other.json()).profile).toBeNull();
});

test.each([
  ["an allergen we have no data for", { allergens: ["mustard"] }],
  ["a city we do not serve", { city: "Kolkata" }],
  ["a location outside the city", { lat: 28.6, lng: 77.2 }],
  ["half a location", { lat: 18.5 }],
  ["an unknown diet", { diet: "keto" }],
  ["a negative budget", { budget: -5 }],
])("saving a profile rejects %s", async (name, change) => {
  const cookie = await signUp(`${name.replaceAll(" ", "-")}@example.com`);
  const response = await putProfile(
    request("PUT", { cookie, body: { ...profile, ...change } }),
  );
  expect(response.status).toBe(400);
});
