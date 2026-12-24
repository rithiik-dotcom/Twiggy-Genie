import { afterEach, beforeAll, expect, test, vi } from "vitest";
import { stepFacts } from "@/components/step-facts";
import { getDb } from "@/db/client";
import { seed } from "@/db/seed";
import { connect, newClient } from "./mcp-client";
import { newUser } from "./helpers";

beforeAll(async () => {
  await seed(getDb());
});
afterEach(() => vi.useRealTimers());

const read = (facts: ReturnType<typeof stepFacts>) => facts.map((lines) => lines.join(" | ")).join("\n");
/** No JSON, no ids, no code names. */
const RAW = /[{}[\]]|\b[a-z]+_[a-zA-Z0-9]|\b[RD]\d{3,4}\b|undefined|null|NaN|Invalid/;

test("every tool explains itself in plain words", async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-24T07:00:00Z") });
  const { token } = await newUser();
  const call = await connect(token);
  const seen = new Set<string>();
  const step = async (name: string, input: Record<string, unknown> = {}) => {
    const result = await call(name, input);
    const text = read(stepFacts(name, input, result));
    expect(text, name).not.toMatch(RAW);
    seen.add(name);
    return { result, text };
  };

  const search = await step("search_restaurants", { query: "dosa", max_price: 400, exclude_allergens: ["tree_nut"] });
  expect(search.text).toContain("Looked for | “dosa”, without tree nut, up to ₹400 a dish");
  expect((await step("search_restaurants", { query: "zzzz" })).text).toContain("Found | ");
  await step("get_menu", { restaurant_id: "R001" });
  await step("add_to_cart", { dish_id: "D0001" });
  await step("update_cart", { dish_id: "D0001", quantity: 2 });
  expect((await step("view_cart")).text).toMatch(/In the cart \| 2 × .+, ₹686/);

  const plan = await step("preview_schedule", { time: "08:00", days: ["mon"], max_total: 900 });
  expect(plan.text).toContain("Never above | ₹900");
  const { schedule_id } = (await step("approve_schedule", { confirmation_id: plan.result.confirmation_id })).result;
  await step("list_schedules");
  expect((await step("change_schedule", { schedule_id, action: "pause" })).text).toContain("Paused it");
  expect((await step("change_schedule", { schedule_id, action: "cancel" })).text).toContain("Schedules | None");
  expect((await step("view_cart")).text).toBe("Cart | Empty");

  await step("add_to_cart", { dish_id: "D0001" });
  const preview = await step("preview_order", { max_total: 500 });
  const order = await step("place_order", { confirmation_id: preview.result.confirmation_id });
  await step("track_order");
  await step("cancel_order", { order_id: order.result.order_id });
  await step("add_to_cart", { dish_id: "D0001" });
  const second = await step("preview_order");
  const { order_id } = (await step("place_order", { confirmation_id: second.result.confirmation_id })).result;
  vi.setSystemTime(new Date("2026-12-24T12:00:00Z"));
  await step("order_history");
  const report = await step("report_problem", { order_id, items: [{ dish_id: "D0001", quantity: 1, problem: "missing" }] });
  expect(report.text).toContain("Refund | ₹343 to your Twiggy Wallet, demo only");

  expect((await step("view_wallet")).text).toContain("Balance | ₹343, demo only\nRefunds | ₹343: 1 × ");
  await step("add_to_cart", { dish_id: "D0001" });
  const saving = await step("preview_order", { voucher: "WELCOME50", payment_method: "wallet" });
  expect(saving.text).toContain("Voucher | WELCOME50, ₹50 off\nTo pay | ₹293, Twiggy Wallet, demo only");

  const { tools } = await (await newClient(token)).listTools();
  expect([...seen].sort()).toEqual(tools.map(({ name }) => name).sort());
});

test("refused, failed, running and unknown steps are plain too", async () => {
  const { token } = await newUser();
  const call = await connect(token);
  for (const [name, input] of [
    ["add_to_cart", { dish_id: "D9999" }],
    ["preview_order", {}],
    ["place_order", { confirmation_id: "cnf_made_up" }],
    ["track_order", { order_id: "ord_made_up" }],
    ["change_schedule", { schedule_id: "sch_made_up", action: "pause" }],
  ] as const) {
    expect(read(stepFacts(name, input, await call(name, input))), name).not.toMatch(RAW);
  }
  const failed = { error: { code: "failed", message: 'MCP error -32602: [{"path":["dish_id"]}]' } };
  expect(read(stepFacts("add_to_cart", {}, failed))).not.toMatch(RAW);
  expect(read(stepFacts("add_to_cart", undefined, null))).toBe("Now | Still working on it");
  expect(read(stepFacts("new_tool", {}, { a_b: 1 }))).toBe("Result | Done");
});
