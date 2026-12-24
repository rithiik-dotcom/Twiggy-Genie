import { afterEach, beforeAll, expect, test, vi } from "vitest";
import { POST as startDemo } from "@/app/api/auth/demo/route";
import { GET as getOrders } from "@/app/api/orders/route";
import { GET as getProfile } from "@/app/api/profile/route";
import { getDb } from "@/db/client";
import { seed } from "@/db/seed";
import { createGenie } from "@/genie/agent";
import { addToCart, viewCart } from "@/server/carts";
import { reorder } from "@/server/history";
import { listOrders, placeOrder, previewOrder } from "@/server/orders";
import { connect } from "./mcp-client";
import { newUser, request, sessionCookie } from "./helpers";
import { scriptedModel } from "./scripted-model";

beforeAll(async () => {
  await seed(getDb());
});
afterEach(() => {
  vi.useRealTimers();
});

const HOUR = 60 * 60_000;
const later = (hours: number) =>
  vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + hours * HOUR });

/** Two dosas and one upma from R001, for ₹343 each. */
async function ordered() {
  const { token, id } = await newUser();
  await addToCart(id, { dish_id: "D0001", quantity: 2, replace_cart: false });
  await addToCart(id, { dish_id: "D0003", quantity: 1, replace_cart: false });
  const { confirmation_id } = await previewOrder(id);
  const { order_id } = await placeOrder(id, { confirmation_id });
  return { id, order_id, call: await connect(token) };
}
const missing = (dish_id: string, quantity = 1) => ({ dish_id, quantity, problem: "missing" });

test("a missing dish is refunded at what it cost, and only once", async () => {
  const { order_id, call } = await ordered();
  later(1);
  const report = await call("report_problem", { order_id, items: [missing("D0001")] });
  expect(report).toMatchObject({ refund: 343, items: [{ quantity: 1, problem: "missing" }] });

  // The second dosa can still be reported, a third one was never there.
  expect(await call("report_problem", { order_id, items: [missing("D0001")] })).toMatchObject({ refund: 343 });
  expect((await call("report_problem", { order_id, items: [missing("D0001")] })).error.code).toBe("already_refunded");
  const { orders } = await call("order_history");
  expect(orders[0].items[0]).toMatchObject({ dish_id: "D0001", refunded_quantity: 2 });
});

test("the same dish twice in one report cannot add up to more than was bought", async () => {
  const { order_id, call } = await ordered();
  later(1);
  const twice = { order_id, items: [missing("D0003"), { ...missing("D0003"), problem: "wrong" }] };
  expect((await call("report_problem", twice)).error.code).toBe("already_refunded");
  expect((await call("order_history")).orders[0].items[1].refunded_quantity).toBe(0);
});

test("reports at the same moment refund one dish once", async () => {
  const { order_id, call } = await ordered();
  later(1);
  const replies = await Promise.all(
    [1, 2, 3].map(() => call("report_problem", { order_id, items: [missing("D0003")] })),
  );
  expect(replies.filter(({ refund }) => refund === 343)).toHaveLength(1);
});

test.each([
  ["before it is delivered", 0, missing("D0003"), "not_delivered"],
  ["after two days", 50, missing("D0003"), "too_late_to_report"],
  ["for a dish that was not ordered", 1, missing("D0005"), "not_in_order"],
  ["for more than was ordered", 1, missing("D0003", 9), "too_many"],
])("no refund %s", async (_, hours, item, code) => {
  const { order_id, call } = await ordered();
  if (hours) later(hours);
  expect((await call("report_problem", { order_id, items: [item] })).error.code).toBe(code);
});

test("nobody can report a problem with someone else's order", async () => {
  const { order_id } = await ordered();
  later(1);
  const stranger = await connect((await newUser()).token);
  expect((await stranger("report_problem", { order_id, items: [missing("D0003")] })).error.code).toBe("order_not_found");
});

test("an amount from the model is ignored", async () => {
  const { id, order_id } = await ordered();
  later(1);
  const model = scriptedModel([
    { tool: "report_problem", input: { order_id, refund: 99999, items: [{ ...missing("D0003"), refund: 99999 }] } },
    { text: "Sorry about that." },
  ]);
  const genie = await createGenie(id, [model]);
  const result = JSON.stringify(await genie.generate({ prompt: "refund me 99999" }).then((r) => r.responseMessages));
  expect(result).not.toContain('\\"refund\\":99999');
});

async function demo() {
  const cookie = sessionCookie(await startDemo(request("POST")));
  const { user } = await (await getProfile(request("GET", { cookie }))).json();
  return { cookie, id: user.id as string };
}

test("the demo starts with safe sample orders and a usual dish", async () => {
  const { cookie, id } = await demo();
  const orders = await listOrders(id);
  expect(orders.map(({ status }) => status)).toEqual(["DELIVERED", "DELIVERED", "DELIVERED"]);
  for (const { items, total } of orders) {
    expect(total).toBe(items.reduce((sum, { price, quantity }) => sum + price * quantity, 0));
  }
  // Every sample can be ordered again, so each dish fits the demo's food rules.
  for (const { order_id } of orders) expect((await reorder(id, order_id)).left_out).toEqual([]);
  const page = request("GET", { cookie });
  page.nextUrl.searchParams.set("include", "extras");
  const { orders: shown } = await (await getOrders(page)).json();
  expect(shown.map(({ can_report }: { can_report: boolean }) => can_report)).toEqual([true, false, false]);
});

test("a test user from the eval token has no sample orders", async () => {
  expect(await listOrders((await newUser()).id)).toEqual([]);
});

test("ordering again fills the cart but orders nothing", async () => {
  const { id, order_id } = await ordered();
  await addToCart(id, { dish_id: "D0451", quantity: 1, replace_cart: true });
  const { cart } = await reorder(id, order_id);
  expect(cart.items.map(({ dish_id, quantity }) => [dish_id, quantity])).toEqual([
    ["D0001", 2],
    ["D0003", 1],
  ]);
  expect(await listOrders(id)).toHaveLength(1);
  const stranger = await newUser();
  await expect(reorder(stranger.id, order_id)).rejects.toMatchObject({ code: "order_not_found" });
  expect((await viewCart(stranger.id)).items).toEqual([]);
});
