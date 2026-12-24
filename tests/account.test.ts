import { eq } from "drizzle-orm";
import { beforeAll, expect, test } from "vitest";
import { POST as changePassword } from "@/app/api/account/password/route";
import { DELETE as deleteAccount, PATCH as rename } from "@/app/api/account/route";
import { POST as logoutEverywhere } from "@/app/api/account/logout-everywhere/route";
import { DELETE as removeAddress, PUT as putAddress } from "@/app/api/addresses/[label]/route";
import { POST as useAddress } from "@/app/api/addresses/[label]/use/route";
import { GET as getAddresses } from "@/app/api/addresses/route";
import { POST as startDemo } from "@/app/api/auth/demo/route";
import { POST as login } from "@/app/api/auth/login/route";
import { POST as signup } from "@/app/api/auth/signup/route";
import { POST as createToken } from "@/app/api/mcp-token/route";
import { GET as getProfile, PUT as putProfile } from "@/app/api/profile/route";
import { getDb } from "@/db/client";
import { orders, savedAddresses, users } from "@/db/schema";
import { seed } from "@/db/seed";
import { addToCart } from "@/server/carts";
import { placeOrder, previewOrder } from "@/server/orders";
import { newUser, request, sessionCookie } from "./helpers";

beforeAll(async () => {
  await seed(getDb());
});

const PASSWORD = "correct horse";
const HOME = { address: "12 MG Road", city: "Bengaluru" };
const WORK = { address: "7 Residency Road", city: "Bengaluru", lat: 12.965, lng: 77.6 };

async function person(email: string) {
  const response = await signup(request("POST", { body: { name: "Asha", email, password: PASSWORD } }));
  const cookie = sessionCookie(response);
  await putProfile(request("PUT", { cookie, body: { diet: "veg", allergens: [], ...HOME } }));
  const { user } = await (await getProfile(request("GET", { cookie }))).json();
  return { cookie, email, id: user.id as string };
}
const works = async (cookie: string) =>
  (await getProfile(request("GET", { cookie }))).status === 200;
const logIn = (email: string, password: string) =>
  login(request("POST", { body: { email, password } }));
const at = (label: string) => ({ params: Promise.resolve({ label }) });
const list = async (cookie: string) =>
  (await (await getAddresses(request("GET", { cookie }))).json()).addresses;

test("a new password needs the old one and ends all other access", async () => {
  const { cookie, email } = await person("password@example.com");
  const other = sessionCookie(await logIn(email, PASSWORD));
  const { token } = await (await createToken(request("POST", { cookie }))).json();
  const change = (current_password: string) =>
    changePassword(request("POST", { cookie, body: { current_password, new_password: "battery staple" } }));

  expect((await change("wrong")).status).toBe(403);
  expect(await works(other)).toBe(true);

  const changed = await change(PASSWORD);
  expect(changed.status).toBe(200);
  expect(await works(sessionCookie(changed))).toBe(true);
  expect(await works(other)).toBe(false);
  expect((await getProfile(request("GET", { token }))).status).toBe(401);
  expect((await logIn(email, PASSWORD)).status).toBe(401);
  expect((await logIn(email, "battery staple")).status).toBe(200);
});

test("logging out everywhere keeps only this browser", async () => {
  const { cookie, email } = await person("everywhere@example.com");
  const other = sessionCookie(await logIn(email, PASSWORD));
  const response = await logoutEverywhere(request("POST", { cookie }));
  expect(await works(other)).toBe(false);
  expect(await works(cookie)).toBe(false);
  expect(await works(sessionCookie(response))).toBe(true);
});

test("deleting an account needs the password and removes everything", async () => {
  const { cookie, id } = await person("delete@example.com");
  await addToCart(id, { dish_id: "D0001", quantity: 1, replace_cart: false });
  const { confirmation_id } = await previewOrder(id);
  await placeOrder(id, { confirmation_id });

  expect((await deleteAccount(request("DELETE", { cookie, body: { password: "no" } }))).status).toBe(403);
  expect((await deleteAccount(request("DELETE", { cookie, body: { password: PASSWORD } }))).status).toBe(200);
  expect(await works(cookie)).toBe(false);
  const db = getDb();
  expect(await db.select().from(users).where(eq(users.id, id))).toEqual([]);
  expect(await db.select().from(orders).where(eq(orders.userId, id))).toEqual([]);
  expect(await db.select().from(savedAddresses).where(eq(savedAddresses.userId, id))).toEqual([]);
});

test("a guest can delete the demo without a password", async () => {
  const cookie = sessionCookie(await startDemo(request("POST")));
  expect((await deleteAccount(request("DELETE", { cookie, body: {} }))).status).toBe(200);
  expect(await works(cookie)).toBe(false);
});

test("an assistant's token cannot change the account or the addresses", async () => {
  const { token } = await newUser();
  const calls = [
    rename(request("PATCH", { token, body: { name: "Hacked" } })),
    deleteAccount(request("DELETE", { token, body: {} })),
    logoutEverywhere(request("POST", { token })),
    putAddress(request("PUT", { token, body: HOME }), at("work")),
    useAddress(request("POST", { token }), at("work")),
  ];
  for (const response of await Promise.all(calls)) expect(response.status).toBe(403);
  expect((await getProfile(request("GET", { token }))).status).toBe(200);
});

test("the first address is Home, and picking another one changes the delivery", async () => {
  const { cookie, id } = await person("addresses@example.com");
  expect(await list(cookie)).toEqual([{ label: "home", ...HOME, in_use: true }]);

  await putAddress(request("PUT", { cookie, body: WORK }), at("work"));
  expect((await list(cookie)).map(({ in_use }: { in_use: boolean }) => in_use)).toEqual([true, false]);

  await addToCart(id, { dish_id: "D0001", quantity: 1, replace_cart: false });
  const before = await previewOrder(id);
  await useAddress(request("POST", { cookie }), at("work"));
  // The user said yes to the old address, so that yes no longer counts.
  await expect(placeOrder(id, before)).rejects.toMatchObject({ code: "cart_changed" });
  expect((await previewOrder(id)).address).toBe(WORK.address);
});

test("the address in use can be edited but not removed", async () => {
  const { cookie } = await person("edit@example.com");
  expect((await removeAddress(request("DELETE", { cookie }), at("home"))).status).toBe(409);
  await putAddress(request("PUT", { cookie, body: { ...HOME, address: "14 MG Road" } }), at("home"));
  const { profile } = await (await getProfile(request("GET", { cookie }))).json();
  expect(profile.address).toBe("14 MG Road");
  expect((await useAddress(request("POST", { cookie }), at("work"))).status).toBe(404);
  expect((await putAddress(request("PUT", { cookie, body: HOME }), at("castle"))).status).toBe(400);
});

test("a user from before saved addresses keeps the old one as Home", async () => {
  const cookie = sessionCookie(await startDemo(request("POST")));
  expect(await list(cookie)).toMatchObject([{ label: "home", address: "12 MG Road", in_use: true }]);
  await putAddress(request("PUT", { cookie, body: WORK }), at("work"));
  expect(await list(cookie)).toHaveLength(2);
});
