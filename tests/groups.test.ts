import { eq } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { getDb } from "@/db/client";
import { dishes, groupOrders, profiles } from "@/db/schema";
import { seed } from "@/db/seed";
import { shares, SPLITS } from "@/domain/split";
import { GET as view } from "@/app/api/groups/[id]/route";
import { POST as join } from "@/app/api/groups/[id]/join/route";
import { PUT as setDish } from "@/app/api/groups/[id]/dishes/route";
import { POST as preview } from "@/app/api/groups/[id]/preview/route";
import { POST as order } from "@/app/api/groups/[id]/order/route";
import { PUT as setSplit } from "@/app/api/groups/[id]/split/route";
import { POST as paid } from "@/app/api/groups/[id]/paid/route";
import { POST as close } from "@/app/api/groups/[id]/close/route";
import { DELETE as removeMember } from "@/app/api/groups/[id]/members/[memberId]/route";
import { POST as start } from "@/app/api/groups/route";
import { POST as demo } from "@/app/api/auth/demo/route";
import { GET as readProfile } from "@/app/api/profile/route";
import { addToCart, viewCart } from "@/server/carts";
import { removeOldGroups } from "@/server/groups";
import { cancelOrder, listOrders, placeOrder, previewOrder } from "@/server/orders";
import { viewWallet } from "@/server/wallet";
import { newUser, request, sessionCookie } from "./helpers";

beforeAll(async () => {
  await seed(getDb());
});
afterEach(async () => {
  vi.useRealTimers();
  await seed(getDb());
});

type Handler = (req: ReturnType<typeof request>, ctx: { params: Promise<{ id: string; memberId: string }> }) => Promise<Response>;

let groupId: string;
/** The host is a vegetarian who is allergic to peanut, in Bengaluru. */
let host: { id: string; cookie: string };

const send = async (handler: unknown, method: string, cookie?: string, body?: unknown, memberId = "") => {
  const response = await (handler as Handler)(request(method, { cookie, body }), {
    params: Promise.resolve({ id: groupId, memberId }),
  });
  const data = await response.json();
  return { status: response.status, data, code: data.error?.code, response };
};

beforeEach(async () => {
  const cookie = sessionCookie(await demo(request("POST")));
  const { user } = await (await readProfile(request("GET", { cookie }))).json();
  host = { id: user.id, cookie };
  const started = await start(request("POST", { cookie, body: { restaurant_id: "R001" } }));
  groupId = (await started.json()).group_id;
});

async function friend(name: string, diet = "nonveg", allergens: string[] = []) {
  const joined = await send(join, "POST", undefined, { name, diet, allergens });
  expect(joined.status).toBe(201);
  return sessionCookie(joined.response);
}
const menu = () => getDb().select().from(dishes).where(eq(dishes.restaurantId, "R001"));
const dishWhere = async (fits: (dish: typeof dishes.$inferSelect) => boolean) => (await menu()).find(fits)!;
const safe = () => dishWhere((dish) => dish.vegType === "veg" && !dish.allergens.includes("peanut"));
const add = (cookie: string | undefined, dish_id: string, quantity = 1) =>
  send(setDish, "PUT", cookie, { dish_id, quantity });

test("friends fill one order from the link, and only the host places it", async () => {
  const dish = await safe();
  const meat = await dishWhere(({ vegType, id }) => vegType !== "veg" && id !== dish.id);
  const ravi = await friend("Ravi");
  const asha = await friend("Asha", "veg");
  await add(host.cookie, dish.id);
  await add(asha, dish.id, 2);
  const { data } = await add(ravi, meat.id);
  expect(data.people.map((one: { name: string; total: number }) => [one.name, one.total])).toEqual([
    ["Guest", dish.price],
    ["Ravi", meat.price],
    ["Asha", 2 * dish.price],
  ]);

  for (const cookie of [ravi, asha, undefined]) {
    expect((await send(preview, "POST", cookie)).status).toBe(401);
  }
  const shown = await send(preview, "POST", host.cookie);
  // Two people want the same dish, and it is one line of three.
  expect(shown.data.items).toContainEqual(expect.objectContaining({ dish_id: dish.id, quantity: 3 }));
  expect(await listOrders(host.id)).toHaveLength(3);
  const placed = await send(order, "POST", host.cookie, { confirmation_id: shown.data.confirmation_id });
  expect(placed.data).toMatchObject({ status: "PLACED", total: 3 * dish.price + meat.price });

  expect((await send(order, "POST", host.cookie, { confirmation_id: shown.data.confirmation_id })).code).toBe("confirmation_used");
  expect(await listOrders(host.id)).toHaveLength(4);
  expect((await add(ravi, dish.id)).code).toBe("group_closed");
  expect((await send(view, "GET", ravi)).data).toMatchObject({ status: "ordered", order: { status: "PLACED" } });
});

test("each dish is checked against the person who adds it", async () => {
  const meat = await dishWhere(({ vegType }) => vegType !== "veg");
  expect((await add(host.cookie, meat.id)).code).toBe("diet_conflict");
  const allergic = await dishWhere(({ allergens }) => allergens.length > 0);
  const ravi = await friend("Ravi", "nonveg", [allergic.allergens[0]]);
  expect((await add(ravi, allergic.id)).code).toBe("allergen_conflict");
  const other = (await getDb().select().from(dishes).where(eq(dishes.restaurantId, "R002")))[0];
  expect((await add(ravi, other.id)).code).toBe("dish_not_found");
});

test("a dish that stops being safe blocks the order without naming the allergy", async () => {
  const dish = await safe();
  const ravi = await friend("Ravi", "veg", ["soy"]);
  await add(ravi, dish.id);
  await getDb().update(dishes).set({ allergens: ["soy"] }).where(eq(dishes.id, dish.id));
  const { code, data } = await send(preview, "POST", host.cookie);
  expect(code).toBe("dish_not_allowed");
  expect(data.error.message).toContain("Ravi");
  expect(data.error.message).not.toMatch(/soy/i);
});

test("a change after the preview needs a new preview", async () => {
  const dish = await safe();
  await add(host.cookie, dish.id);
  const ravi = await friend("Ravi");
  const { data } = await send(preview, "POST", host.cookie);
  await add(ravi, dish.id);
  expect((await send(order, "POST", host.cookie, data)).code).toBe("cart_changed");
  const again = await send(preview, "POST", host.cookie);
  await getDb().update(profiles).set({ address: "Another street" }).where(eq(profiles.userId, host.id));
  expect((await send(order, "POST", host.cookie, again.data)).code).toBe("cart_changed");
  expect(await listOrders(host.id)).toHaveLength(3);
});

test("above ₹2,000 the host says yes twice", async () => {
  const dish = await safe();
  await add(host.cookie, dish.id, 10);
  expect(dish.price * 10).toBeGreaterThan(2000);
  const { data } = await send(preview, "POST", host.cookie);
  expect(data.needs_second_confirmation).toBe(true);
  const first = await send(order, "POST", host.cookie, data);
  expect(first.code).toBe("second_confirmation_required");
  expect(await listOrders(host.id)).toHaveLength(3);
  expect((await send(order, "POST", host.cookie, { confirmation_id: first.data.error.confirmation_id })).status).toBe(201);
});

test("two yeses at the same moment order once", async () => {
  await add(host.cookie, (await safe()).id);
  const { data } = await send(preview, "POST", host.cookie);
  const results = await Promise.all([1, 2, 3].map(() => send(order, "POST", host.cookie, data)));
  expect(results.map(({ status }) => status).sort()).toEqual([201, 409, 409]);
  expect(await listOrders(host.id)).toHaveLength(4);
});

test("a group id and a cart id never work for each other, and the cart is left alone", async () => {
  const dish = await safe();
  await add(host.cookie, dish.id);
  await addToCart(host.id, { dish_id: dish.id, quantity: 1, replace_cart: false });
  const group = await send(preview, "POST", host.cookie);
  await expect(placeOrder(host.id, group.data)).rejects.toMatchObject({ code: "cart_changed" });
  const mine = await previewOrder(host.id);
  expect((await send(order, "POST", host.cookie, { confirmation_id: mine.confirmation_id })).code).toBe("cart_changed");
  const again = await send(preview, "POST", host.cookie);
  expect((await send(order, "POST", host.cookie, again.data)).status).toBe(201);
  expect((await viewCart(host.id)).items).toHaveLength(1);
});

test("what people can see", async () => {
  await friend("Ravi", "jain", ["dairy"]);
  const asha = await friend("Asha");
  const stranger = await send(view, "GET");
  expect(stranger.data).toMatchObject({ you: null, people: [], people_count: 3, total: null, order: null });
  const seen = JSON.stringify((await send(view, "GET", asha)).data);
  expect(seen).toContain("Ravi");
  expect(seen).not.toMatch(/jain|dairy|peanut|MG Road|browser/);
});

test("strangers and other accounts cannot touch the group", async () => {
  const dish = await safe();
  expect((await add(undefined, dish.id)).code).toBe("join_first");
  expect((await add("twiggy_friend=made-up", dish.id)).code).toBe("join_first");
  const other = sessionCookie(await demo(request("POST")));
  expect((await add(other, dish.id)).code).toBe("join_first");
  for (const handler of [preview, close]) expect((await send(handler, "POST", other)).code).toBe("host_only");
  expect((await send(order, "POST", other, { confirmation_id: "cnf_x" })).code).toBe("invalid_confirmation");
});

test("the host can remove a friend and close the group", async () => {
  const ravi = await friend("Ravi");
  await add(ravi, (await safe()).id);
  const { data } = await send(view, "GET", host.cookie);
  const id = data.people[1].member_id;
  const other = sessionCookie(await demo(request("POST")));
  expect((await send(removeMember, "DELETE", other, undefined, id)).code).toBe("host_only");
  expect((await send(removeMember, "DELETE", host.cookie, undefined, id)).data).toMatchObject({ people_count: 1, total: 0 });
  expect((await add(ravi, (await safe()).id)).code).toBe("join_first");
  expect((await send(close, "POST", host.cookie)).data.status).toBe("closed");
  expect((await send(join, "POST", undefined, { name: "Late", diet: "veg", allergens: [] })).code).toBe("group_closed");
});

test("limits: portions, people and time", async () => {
  const dish = await safe();
  const second = await dishWhere(({ id, vegType, allergens }) => id !== dish.id && vegType === "veg" && !allergens.includes("peanut"));
  await add(host.cookie, dish.id, 9);
  expect((await add(host.cookie, second.id, 2)).code).toBe("too_many");
  const ravi = await friend("Ravi");
  expect((await send(join, "POST", ravi, { name: "Ravi", diet: "veg", allergens: [] })).code).toBe("already_joined");
  for (let i = 0; i < 8; i++) await friend(`Friend ${i}`);
  expect((await send(join, "POST", undefined, { name: "Late", diet: "veg", allergens: [] })).code).toBe("group_full");

  vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 3 * 60 * 60_000 + 1000 });
  expect((await add(ravi, dish.id)).code).toBe("group_closed");
  expect((await send(preview, "POST", host.cookie)).code).toBe("group_closed");
  vi.setSystemTime(Date.now() + 24 * 60 * 60_000);
  await removeOldGroups();
  expect(await getDb().select().from(groupOrders).where(eq(groupOrders.id, groupId))).toEqual([]);
});

test("starting again at the same restaurant opens the same group", async () => {
  const again = await start(request("POST", { cookie: host.cookie, body: { restaurant_id: "R001" } }));
  expect((await again.json()).group_id).toBe(groupId);
  const mumbai = await newUser({ city: "Mumbai" });
  const refused = await start(request("POST", { token: mumbai.token, body: { restaurant_id: "R001" } }));
  expect((await refused.json()).error.code).toBe("out_of_area");
});

test("shares always add up to the bill, and who eats nothing pays nothing", () => {
  expect(shares("host", [100, 250, 0])).toEqual([350, 0, 0]);
  expect(shares("own", [100, 250, 0])).toEqual([100, 250, 0]);
  expect(shares("equal", [100, 0, 250, 150])).toEqual([167, 0, 167, 166]);
  expect(shares("equal", [0, 0])).toEqual([0, 0]);
  // A voucher makes every share smaller, in proportion or equally.
  expect(shares("host", [300, 100], 50)).toEqual([350, 0]);
  expect(shares("own", [300, 100, 0], 50)).toEqual([263, 87, 0]);
  expect(shares("equal", [300, 100, 0], 51)).toEqual([175, 174, 0]);
  for (const split of SPLITS) {
    for (let people = 1; people <= 10; people++) {
      const totals = Array.from({ length: people }, (_, i) => (i * 137) % 401);
      const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
      expect(sum(shares(split, totals))).toBe(sum(totals));
    }
  }
});

test("the host picks the split, and friends mark their share as paid", async () => {
  const dish = await safe();
  const ravi = await friend("Ravi");
  await friend("Asha");
  await add(host.cookie, dish.id);
  await add(ravi, dish.id, 2);
  const split = (cookie: string | undefined, value: string) => send(setSplit, "PUT", cookie, { split: value });
  const of = (data: { people: { share: number }[] }) => data.people.map(({ share }) => share);

  expect(of((await send(view, "GET", ravi)).data)).toEqual([3 * dish.price, 0, 0]);
  expect((await split(ravi, "own")).status).toBe(401);
  expect((await split(sessionCookie(await demo(request("POST"))), "own")).code).toBe("host_only");
  expect((await split(host.cookie, "someone")).code).toBe("invalid_input");
  expect(of((await split(host.cookie, "own")).data)).toEqual([dish.price, 2 * dish.price, 0]);

  // The yes also covers how the bill is shared.
  const old = await send(preview, "POST", host.cookie);
  const equal = (await split(host.cookie, "equal")).data;
  expect(of(equal).reduce((a, b) => a + b)).toBe(3 * dish.price);
  expect((await send(order, "POST", host.cookie, old.data)).code).toBe("cart_changed");

  expect((await send(paid, "POST", ravi)).code).toBe("nothing_to_pay");
  const shown = await send(preview, "POST", host.cookie);
  expect(shown.data.shares.map(({ name }: { name: string }) => name)).toEqual(["Guest", "Ravi"]);
  const placed = await send(order, "POST", host.cookie, shown.data);
  expect(placed.data.total).toBe(3 * dish.price);
  expect((await split(host.cookie, "own")).code).toBe("group_closed");
  expect((await send(paid, "POST", host.cookie)).code).toBe("nothing_to_pay");
  expect((await send(paid, "POST")).code).toBe("join_first");
  expect((await send(paid, "POST", ravi)).status).toBe(200);
  const seen = (await send(view, "GET", host.cookie)).data.people;
  expect(seen.map(({ has_paid }: { has_paid: boolean }) => has_paid)).toEqual([false, true, false]);
});

test("a voucher makes the shares smaller, and the wallet pays the whole bill", async () => {
  const dish = await safe();
  const ravi = await friend("Ravi");
  await add(host.cookie, dish.id);
  await add(ravi, dish.id);
  await send(setSplit, "PUT", host.cookie, { split: "equal" });
  const shown = await send(preview, "POST", host.cookie, { voucher: "WELCOME50", payment_method: "wallet" });
  const paidTotal = 2 * dish.price - 50;
  expect(shown.data.payment.to_pay).toBe(paidTotal);
  expect(shown.data.shares.map(({ share }: { share: number }) => share)).toEqual([paidTotal / 2, paidTotal / 2]);

  const { order_id } = (await send(order, "POST", host.cookie, shown.data)).data;
  expect((await viewWallet(host.id)).balance).toBe(1000 - paidTotal);
  const seen = (await send(view, "GET", ravi)).data;
  expect(seen.people.map(({ share }: { share: number }) => share)).toEqual([paidTotal / 2, paidTotal / 2]);
  await cancelOrder(host.id, order_id);
  expect((await viewWallet(host.id)).balance).toBe(1000);
});
