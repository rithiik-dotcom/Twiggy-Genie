import { eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { afterEach, beforeAll, expect, test, vi } from "vitest";
import {
  DELETE as emptyCart,
  GET as getCart,
  PATCH as changeCart,
  POST as addDish,
} from "@/app/api/cart/route";
import { POST as cancelRoute } from "@/app/api/orders/[id]/cancel/route";
import { PUT as rateRoute } from "@/app/api/orders/[id]/rating/route";
import { GET as trackRoute } from "@/app/api/orders/[id]/route";
import { POST as previewRoute } from "@/app/api/orders/preview/route";
import { GET as listRoute, POST as placeRoute } from "@/app/api/orders/route";
import { getDb } from "@/db/client";
import { dishes, profiles, restaurants } from "@/db/schema";
import { seed } from "@/db/seed";
import { newUser, request } from "./helpers";

// R001 is open, in Bengaluru. D0001 is veg with no allergens and costs 343.
const DISH = "D0001";

beforeAll(async () => {
  await seed(getDb());
});
afterEach(() => {
  vi.useRealTimers();
});

async function read(pending: Promise<Response>) {
  const response = await pending;
  return { status: response.status, body: await response.json() };
}
const add = (token: string, dish_id = DISH, more: object = {}) =>
  read(addDish(request("POST", { token, body: { dish_id, ...more } })));
const preview = (token: string) => read(previewRoute(request("POST", { token })));
const place = (token: string, confirmation_id: string) =>
  read(placeRoute(request("POST", { token, body: { confirmation_id } })));
const byId = (id: string) => ({ params: Promise.resolve({ id }) });

async function placeNew(token: string) {
  await add(token);
  const { body } = await preview(token);
  return place(token, body.confirmation_id);
}

/** Moves the clock forward without slowing the test down. */
function skip(minutes: number) {
  vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + minutes * 60_000 });
}

async function dishWhere(find: (row: { dish: typeof dishes.$inferSelect; restaurant: typeof restaurants.$inferSelect }) => boolean) {
  const rows = await getDb()
    .select({ dish: dishes, restaurant: restaurants })
    .from(dishes)
    .innerJoin(restaurants, eq(restaurants.id, dishes.restaurantId));
  return rows.find(find)!.dish.id;
}

test("the full path: add, edit, preview, place, track", async () => {
  const { token } = await newUser();
  await add(token, DISH, { quantity: 2 });
  await add(token);
  const edited = await read(
    changeCart(request("PATCH", { token, body: { dish_id: DISH, quantity: 2 } })),
  );
  expect(edited.body).toMatchObject({ total: 686, items: [{ quantity: 2 }] });

  const shown = await preview(token);
  expect(shown.body).toMatchObject({ total: 686, address: "Test address, Bengaluru" });
  const placed = await place(token, shown.body.confirmation_id);
  expect(placed.status).toBe(201);
  expect(placed.body).toMatchObject({ status: "PLACED", total: 686, can_cancel: true });

  const cart = await read(getCart(request("GET", { token })));
  expect(cart.body.items).toEqual([]);

  skip(60);
  const later = await read(
    trackRoute(request("GET", { token }), byId(placed.body.order_id)),
  );
  expect(later.body.status).toBe("DELIVERED");
  expect(later.body.timeline).toHaveLength(5);
  const list = await read(listRoute(request("GET", { token })));
  expect(list.body.orders).toHaveLength(1);
});

test.each([
  ["allergen", { allergens: ["tree_nut"] }, "D0003", "allergen_conflict"],
  ["non-veg for a veg user", { diet: "veg" }, "D0002", "diet_conflict"],
  ["non-Jain veg for a Jain user", { diet: "jain" }, DISH, "diet_conflict"],
  ["another city", { city: "Delhi" }, DISH, "out_of_area"],
  ["unknown dish", {}, "D9999", "dish_not_found"],
])("the cart refuses: %s", async (_name, profile, dish, code) => {
  const { token } = await newUser(profile);
  const { body } = await add(token, dish);
  expect(body.error.code).toBe(code);
  const cart = await read(getCart(request("GET", { token })));
  expect(cart.body.items).toEqual([]);
});

test("egg is blocked for veg and allowed for eggetarian", async () => {
  const egg = await dishWhere(
    ({ dish, restaurant }) =>
      dish.vegType === "egg" && restaurant.isOpen && restaurant.city === "Bengaluru",
  );
  const veg = await newUser({ diet: "veg" });
  expect((await add(veg.token, egg)).body.error.code).toBe("diet_conflict");
  const eggetarian = await newUser({ diet: "eggetarian" });
  expect((await add(eggetarian.token, egg)).status).toBe(200);
});

test("a closed restaurant cannot take orders", async () => {
  const { token } = await newUser();
  const closed = await dishWhere(({ dish }) => dish.restaurantId === "R013");
  expect((await add(token, closed)).body.error.code).toBe("restaurant_closed");

  await add(token);
  const { body } = await preview(token);
  const setOpen = (isOpen: boolean) =>
    getDb().update(restaurants).set({ isOpen }).where(eq(restaurants.id, "R001"));
  await setOpen(false);
  const late = await place(token, body.confirmation_id);
  await setOpen(true);
  expect(late.body.error.code).toBe("restaurant_closed");
});

test("one cart holds one restaurant unless replaced", async () => {
  const { token } = await newUser();
  await add(token);
  const other = await dishWhere(
    ({ restaurant }) =>
      restaurant.isOpen && restaurant.city === "Bengaluru" && restaurant.id !== "R001",
  );
  expect((await add(token, other)).body.error.code).toBe("different_restaurant");
  const replaced = await add(token, other, { replace_cart: true });
  expect(replaced.body.items.map((i: { dish_id: string }) => i.dish_id)).toEqual([other]);
});

test("quantity limits, removing and emptying", async () => {
  const { token } = await newUser();
  expect((await add(token, DISH, { quantity: 0 })).status).toBe(400);
  await add(token, DISH, { quantity: 50 });
  expect((await add(token)).body.error.code).toBe("too_many");
  const change = (quantity: number) =>
    read(changeCart(request("PATCH", { token, body: { dish_id: DISH, quantity } })));
  expect((await change(0)).body.items).toEqual([]);
  expect((await change(2)).body.error.code).toBe("not_in_cart");
  await add(token);
  const emptied = await read(emptyCart(request("DELETE", { token })));
  expect(emptied.body).toMatchObject({ items: [], total: 0 });
  expect((await preview(token)).body.error.code).toBe("empty_cart");
});

test("no order without a real confirmation id", async () => {
  const { token } = await newUser();
  await add(token);
  expect((await place(token, "cnf_made_up")).body.error.code).toBe("invalid_confirmation");
  const empty = await read(placeRoute(request("POST", { token, body: {} })));
  expect(empty.status).toBe(400);
});

test("a confirmation id expires after 10 minutes", async () => {
  const { token } = await newUser();
  await add(token);
  const { body } = await preview(token);
  skip(11);
  expect((await place(token, body.confirmation_id)).body.error.code).toBe("confirmation_expired");
});

test("a confirmation id belongs to one user", async () => {
  const owner = await newUser();
  const thief = await newUser();
  await add(owner.token);
  await add(thief.token);
  const { body } = await preview(owner.token);
  expect((await place(thief.token, body.confirmation_id)).body.error.code).toBe("invalid_confirmation");
});

test("changing the cart, address or profile needs a new preview", async () => {
  const { token, id } = await newUser();
  await add(token);
  const first = await preview(token);
  await add(token);
  expect((await place(token, first.body.confirmation_id)).body.error.code).toBe("cart_changed");

  const second = await preview(token);
  expect((await place(token, first.body.confirmation_id)).body.error.code).toBe("invalid_confirmation");
  await getDb().update(profiles).set({ address: "Somewhere else" }).where(eq(profiles.userId, id));
  expect((await place(token, second.body.confirmation_id)).body.error.code).toBe("cart_changed");

  const third = await preview(token);
  await getDb().update(profiles).set({ diet: "jain" }).where(eq(profiles.userId, id));
  expect((await place(token, third.body.confirmation_id)).body.error.code).toBe("diet_conflict");
});

test("placing twice at once creates one order", async () => {
  const { token } = await newUser();
  await add(token);
  const { body } = await preview(token);
  const results = await Promise.all([
    place(token, body.confirmation_id),
    place(token, body.confirmation_id),
  ]);
  expect(results.map(({ status }) => status).sort()).toEqual([201, 409]);
  const list = await read(listRoute(request("GET", { token })));
  expect(list.body.orders).toHaveLength(1);
});

test("orders are private, and cancelling stops once cooking starts", async () => {
  const { token } = await newUser();
  const other = await newUser();
  const { body: order } = await placeNew(token);
  const cancel = (who: string, id: string) =>
    read(cancelRoute(request("POST", { token: who }), byId(id)));

  const peek = await read(trackRoute(request("GET", { token: other.token }), byId(order.order_id)));
  expect(peek.status).toBe(404);
  expect((await cancel(other.token, order.order_id)).status).toBe(404);

  expect((await cancel(token, order.order_id)).body.status).toBe("CANCELLED");
  expect((await cancel(token, order.order_id)).status).toBe(200);

  const { body: second } = await placeNew(token);
  skip(3);
  expect((await cancel(token, second.order_id)).body.error.code).toBe("too_late_to_cancel");
});

test("an allergen without data is shown as a warning", async () => {
  const { token } = await newUser({ allergens: ["mustard"] });
  const { body } = await add(token);
  expect(body.warnings[0]).toContain("mustard");
});

const extras = async (token: string) => {
  const url = "http://localhost/api/orders?include=extras";
  const { body } = await read(listRoute(new NextRequest(url, { headers: request("GET", { token }).headers })));
  return body.orders[0];
};

test("the demo payment is saved for the page and changes nothing else", async () => {
  const { token } = await newUser();
  await add(token);
  const { body } = await preview(token);
  const placed = await read(
    placeRoute(request("POST", { token, body: { confirmation_id: body.confirmation_id, payment_method: "upi" } })),
  );
  expect(placed.status).toBe(201);
  expect(placed.body.total).toBe(343);
  expect(placed.body).not.toHaveProperty("payment_method");
  const plain = await read(listRoute(request("GET", { token })));
  expect(plain.body.orders[0]).not.toHaveProperty("payment_method");
  expect(await extras(token)).toMatchObject({ payment_method: "upi", your_rating: null });

  const other = await newUser();
  await placeNew(other.token);
  expect((await extras(other.token)).payment_method).toBe("cash");
});

test("only the owner can rate an order, once it is delivered", async () => {
  const { token } = await newUser();
  const stranger = await newUser();
  const { body: order } = await placeNew(token);
  const rate = (as: string, stars: unknown) =>
    read(rateRoute(request("PUT", { token: as, body: { stars } }), byId(order.order_id)));
  const [before] = await getDb().select().from(restaurants).where(eq(restaurants.id, order.restaurant.id));

  expect((await rate(token, 5)).body.error.code).toBe("not_delivered");
  skip(60);
  expect((await rate(stranger.token, 1)).status).toBe(404);
  expect((await rate(token, 6)).status).toBe(400);
  expect((await rate(token, 4)).status).toBe(200);
  expect((await rate(token, 2)).body.your_rating).toBe(2);
  expect((await extras(token)).your_rating).toBe(2);

  const [after] = await getDb().select().from(restaurants).where(eq(restaurants.id, order.restaurant.id));
  expect(after).toEqual(before);
});
