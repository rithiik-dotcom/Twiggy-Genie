import { eq } from "drizzle-orm";
import { afterEach, beforeAll, expect, test, vi } from "vitest";
import { GET as events } from "@/app/api/orders/events/route";
import { getDb } from "@/db/client";
import { profiles } from "@/db/schema";
import { seed } from "@/db/seed";
import { orderNews } from "@/domain/order-news";
import { addToCart } from "@/server/carts";
import { cancelOrder, placeOrder, previewOrder } from "@/server/orders";
import { connect } from "./mcp-client";
import { newUser, request } from "./helpers";

beforeAll(async () => {
  await seed(getDb());
});
afterEach(() => {
  vi.useRealTimers();
});

async function order(userId: string, dishId: string) {
  await addToCart(userId, { dish_id: dishId, quantity: 1, replace_cart: true });
  const { confirmation_id } = await previewOrder(userId);
  return placeOrder(userId, { confirmation_id });
}

test("a new user has no usual and no past orders", async () => {
  const { token } = await newUser();
  expect(await (await connect(token))("order_history")).toEqual({ usual: null, orders: [] });
});

test("the usual is the dish ordered most, and cancelled orders do not count", async () => {
  const { token, id } = await newUser();
  await order(id, "D0001");
  await order(id, "D0001");
  for (let i = 0; i < 3; i++) await cancelOrder(id, (await order(id, "D0002")).order_id);

  const { usual, orders } = await (await connect(token))("order_history");
  expect(usual).toMatchObject({ dish_id: "D0001", times_ordered: 2 });
  expect(orders).toHaveLength(5);
  expect(orders[0]).toMatchObject({
    status: "CANCELLED",
    items: [{ dish_id: "D0002", can_order_now: true }],
  });
  expect(JSON.stringify(orders)).not.toContain("address");
});

test("a dish that no longer fits the allergies is not offered as the usual", async () => {
  const { token, id } = await newUser();
  const { items } = await order(id, "D0001");
  await order(id, "D0001");
  // An allergy to a word in the dish's name blocks it, whatever its data says.
  const word = items[0].name.split(" ").find((part) => part.length > 4)!.toLowerCase();
  await getDb().update(profiles).set({ allergens: [word] }).where(eq(profiles.userId, id));

  const { usual, orders } = await (await connect(token))("order_history");
  expect(usual).toBeNull();
  expect(orders[0].items[0].can_order_now).toBe(false);
});

test("one user never sees another user's orders", async () => {
  await order((await newUser()).id, "D0001");
  const { orders } = await (await connect((await newUser()).token))("order_history");
  expect(orders).toEqual([]);
});

/** Reads the stream one update at a time. */
function reader(response: Response) {
  const stream = response.body!.pipeThrough(new TextDecoderStream()).getReader();
  return async () => {
    const { value, done } = await stream.read();
    return done ? null : JSON.parse(value.replace(/^data: /, "")).orders;
  };
}

test("the live stream sends the orders, then a change, then ends", async () => {
  const { token, id } = await newUser();
  const { order_id } = await order(id, "D0001");
  const response = await events(request("GET", { token }));
  expect(response.headers.get("content-type")).toBe("text/event-stream");

  const next = reader(response);
  expect(await next()).toMatchObject([{ order_id, status: "PLACED" }]);
  await cancelOrder(id, order_id);
  let latest = await next();
  while (latest?.[0].status === "PLACED") latest = await next();
  expect(latest).toMatchObject([{ order_id, status: "CANCELLED" }]);
  expect(await next()).toBeNull();
});

test("the live stream needs a login", async () => {
  expect((await events(request("GET"))).status).toBe(401);
});

test("news follows the chat's language and skips what the user did", () => {
  const news = { restaurant: "Urban Co 37", minutesLeft: 9 };
  expect(orderNews("OUT_FOR_DELIVERY", "english", news)).toContain("about 9 min");
  expect(orderNews("OUT_FOR_DELIVERY", "hinglish", news)).toContain("9 minute");
  expect(orderNews("DELIVERED", "hindi", news)).toMatch(/[\u0900-\u097F]/);
  expect(orderNews("PLACED", "english", news)).toBeNull();
  expect(orderNews("CANCELLED", "english", news)).toBeNull();
});
