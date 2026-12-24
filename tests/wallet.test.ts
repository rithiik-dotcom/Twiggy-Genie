import { afterEach, beforeAll, expect, test, vi } from "vitest";
import { GET as walletRoute, POST as topUpRoute } from "@/app/api/wallet/route";
import { POST as startDemo } from "@/app/api/auth/demo/route";
import { getDb } from "@/db/client";
import { seed } from "@/db/seed";
import { discountOf, findOffer, OFFERS } from "@/domain/offers";
import { addToCart } from "@/server/carts";
import { cancelOrder, listOrders, placeOrder, previewOrder } from "@/server/orders";
import { topUp, viewWallet } from "@/server/wallet";
import { connect } from "./mcp-client";
import { newUser, request, sessionCookie } from "./helpers";

beforeAll(async () => {
  await seed(getDb());
});
afterEach(() => {
  vi.useRealTimers();
});

const HOUR = 60 * 60_000;
const later = (hours: number) =>
  vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + hours * HOUR });
/** D0001 costs ₹343. */
const fill = (id: string, quantity = 1) =>
  addToCart(id, { dish_id: "D0001", quantity, replace_cart: false });

async function shopper(money: 0 | 500 | 1000 | 2000 = 0) {
  const { id, token } = await newUser();
  if (money) await topUp(id, { amount: money });
  return { id, token };
}
const balance = async (id: string) => (await viewWallet(id)).balance;

test("over MCP: pay with the wallet, and the money leaves once", async () => {
  const { id, token } = await shopper(1000);
  const call = await connect(token);
  await call("add_to_cart", { dish_id: "D0001" });
  const preview = await call("preview_order", { payment_method: "wallet" });
  expect(preview.payment).toEqual({ method: "wallet", voucher: null, discount: 0, to_pay: 343 });
  expect(await balance(id)).toBe(1000);

  const order = await call("place_order", { confirmation_id: preview.confirmation_id });
  expect(order).toMatchObject({ total: 343, payment: { method: "wallet", to_pay: 343 } });
  expect(await call("view_wallet")).toMatchObject({
    balance: 657,
    entries: [{ kind: "paid", amount: -343, order_id: order.order_id }, { kind: "added", amount: 1000 }],
  });
});

test("an order that says nothing about payment looks as before, with an empty wallet too", async () => {
  const { id, token } = await shopper();
  const call = await connect(token);
  await call("add_to_cart", { dish_id: "D0001" });
  const preview = await call("preview_order");
  expect(preview).not.toHaveProperty("payment");
  const order = await call("place_order", { confirmation_id: preview.confirmation_id });
  expect(order.status).toBe("PLACED");
  expect(order).not.toHaveProperty("payment");
  await cancelOrder(id, order.order_id);
  // Cash was never paid, so none comes back.
  expect(await viewWallet(id)).toMatchObject({ balance: 0, entries: [] });
});

test("a wallet with too little is refused, and nothing is ordered", async () => {
  const { id } = await shopper(500);
  await fill(id, 2);
  await expect(previewOrder(id, { payment_method: "wallet" })).rejects.toMatchObject({ code: "wallet_too_low" });

  // Also when the choice only comes with the order.
  const { confirmation_id } = await previewOrder(id);
  await expect(placeOrder(id, { confirmation_id, payment_method: "wallet" })).rejects.toMatchObject({ code: "wallet_too_low" });
  expect(await listOrders(id)).toEqual([]);
  expect(await balance(id)).toBe(500);
});

test("two yeses at the same moment take the money once", async () => {
  const { id } = await shopper(1000);
  await fill(id);
  const { confirmation_id } = await previewOrder(id, { payment_method: "wallet" });
  const results = await Promise.allSettled([1, 2, 3].map(() => placeOrder(id, { confirmation_id })));
  expect(results.filter(({ status }) => status === "fulfilled")).toHaveLength(1);
  expect(await balance(id)).toBe(657);
});

test("a voucher counts once, and a cancelled order gives it and the money back", async () => {
  const { id } = await shopper(1000);
  await fill(id);
  const first = await previewOrder(id, { payment_method: "wallet", voucher: " welcome50 " });
  expect(first).toMatchObject({ total: 343, payment: { voucher: "WELCOME50", discount: 50, to_pay: 293 } });
  const { order_id } = await placeOrder(id, first);
  expect(await balance(id)).toBe(707);

  await fill(id);
  await expect(previewOrder(id, { voucher: "WELCOME50" })).rejects.toMatchObject({ code: "voucher_not_valid" });
  await cancelOrder(id, order_id);
  await cancelOrder(id, order_id).catch(() => undefined);
  expect(await balance(id)).toBe(1000);
  expect((await previewOrder(id, { voucher: "WELCOME50" })).payment?.discount).toBe(50);
});

test.each([
  ["an unknown code", "FREEFOOD", undefined],
  ["too small an order", "TWIGGY10", undefined],
  ["another way to pay", "UPI30", undefined],
  ["another way to pay, named", "UPI30", "card" as const],
])("no discount for %s", async (_, voucher, payment_method) => {
  const { id } = await shopper();
  await fill(id);
  await expect(previewOrder(id, { voucher, payment_method })).rejects.toMatchObject({ code: "voucher_not_valid" });
});

test("a payment offer cannot be kept while paying another way", async () => {
  const { id } = await shopper();
  await fill(id);
  const { confirmation_id, payment } = await previewOrder(id, { voucher: "UPI30", payment_method: "upi" });
  expect(payment?.to_pay).toBe(313);
  await expect(placeOrder(id, { confirmation_id, payment_method: "cash" })).rejects.toMatchObject({ code: "voucher_not_valid" });
});

test("limits look at the price before the discount", async () => {
  const { id } = await shopper();
  await fill(id);
  await expect(previewOrder(id, { max_total: 300, voucher: "WELCOME50" })).rejects.toMatchObject({ code: "over_limit" });

  // ₹2,058 minus ₹200 is under ₹2,000, and still needs the second yes.
  await fill(id, 5);
  const preview = await previewOrder(id, { voucher: "FEAST200", payment_method: "card" });
  expect(preview).toMatchObject({ needs_second_confirmation: true, payment: { to_pay: 1858 } });
  const refused = await placeOrder(id, preview).catch((error) => error);
  expect(refused.code).toBe("second_confirmation_required");
  // The second id still knows the voucher and the way to pay.
  const order = await placeOrder(id, { confirmation_id: refused.details.confirmation_id });
  expect(order.payment).toEqual({ method: "card", voucher: "FEAST200", discount: 200, to_pay: 1858 });
});

test("a refund is what was really paid, and lands in the wallet", async () => {
  const { id, token } = await shopper();
  await fill(id, 2);
  const preview = await previewOrder(id, { voucher: "TWIGGY10" });
  expect(preview.payment?.to_pay).toBe(686 - 68);
  const { order_id } = await placeOrder(id, preview);
  later(1);
  const call = await connect(token);
  const report = (quantity: number) =>
    call("report_problem", { order_id, items: [{ dish_id: "D0001", quantity, problem: "missing" }] });
  expect((await report(1)).refund).toBe(309);
  await report(1);
  expect(await viewWallet(id)).toMatchObject({ balance: 618, entries: [{ kind: "refund" }, { kind: "refund" }] });
});

test("only the person in the browser can add money, up to a limit", async () => {
  const { token } = await shopper();
  expect((await topUpRoute(request("POST", { token, body: { amount: 500 } }))).status).toBe(403);

  const cookie = sessionCookie(await startDemo(request("POST")));
  const add = (amount: number) => topUpRoute(request("POST", { cookie, body: { amount } }));
  expect((await (await walletRoute(request("GET", { cookie }))).json()).balance).toBe(1000);
  expect((await (await add(2000)).json()).balance).toBe(3000);
  for (const amount of [-500, 1, 1e9]) expect((await add(amount)).status).toBe(400);
  for (let i = 0; i < 3; i++) await add(2000);
  expect((await add(2000)).status).toBe(409);
  expect((await walletRoute(request("GET"))).status).toBe(401);
});

test("a wallet is only its owner's", async () => {
  const { id } = await shopper(1000);
  const other = await shopper();
  expect(await viewWallet(other.id)).toMatchObject({ balance: 0, entries: [] });
  await fill(other.id);
  await expect(previewOrder(other.id, { payment_method: "wallet" })).rejects.toMatchObject({ code: "wallet_too_low" });
  expect(await balance(id)).toBe(1000);
});

test("no voucher takes off more than the smallest order it allows", () => {
  for (const offer of OFFERS) {
    expect(discountOf(offer, offer.minTotal)).toBeLessThan(offer.minTotal);
    expect(findOffer(offer.code.toLowerCase())).toBe(offer);
  }
});
