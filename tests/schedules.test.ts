import { eq } from "drizzle-orm";
import { afterEach, beforeAll, expect, test, vi } from "vitest";
import { getDb } from "@/db/client";
import { dishes, profiles, restaurants, scheduleRuns } from "@/db/schema";
import { seed } from "@/db/seed";
import { DAY_KEYS, daysText, nextRun, windowText } from "@/domain/schedule";
import { createGenie } from "@/genie/agent";
import { addToCart, viewCart } from "@/server/carts";
import { listOrders } from "@/server/orders";
import { runDueSchedules } from "@/server/schedules";
import { connect } from "./mcp-client";
import { newUser } from "./helpers";
import { scriptedModel } from "./scripted-model";

beforeAll(async () => {
  await seed(getDb());
});
afterEach(async () => {
  vi.useRealTimers();
  await seed(getDb());
});

const at = (india: string) => new Date(`${india}:00+05:30`);
const setNow = (india: string) => vi.useFakeTimers({ toFake: ["Date"], now: at(india) });
const DAILY = { time: "08:00", days: [...DAY_KEYS] };

test.each([
  ["later today", { time: "20:00", date: "2026-12-24" }, "2026-12-24T20:00"],
  ["daily, today's time has passed", DAILY, "2026-12-25T08:00"],
  ["one weekday, next week", { time: "08:00", days: ["thu" as const] }, "2026-12-31T08:00"],
  ["just after midnight in India", { time: "00:10", days: ["fri" as const] }, "2026-12-25T00:10"],
])("next run: %s", (_, when, expected) => {
  // 24 December 2026 is a Thursday.
  expect(nextRun(when, at("2026-12-24T13:00"))).toEqual(at(expected));
});

test("a date in the past has no next run, and people see a window", () => {
  expect(nextRun({ time: "08:00", date: "2026-12-24" }, at("2026-12-24T08:00"))).toBeNull();
  expect(windowText("08:00")).toBe("ordered between 8:00 AM and 8:30 AM");
  expect(windowText("23:45")).toBe("ordered between 11:45 PM and 12:15 AM");
  expect(daysText({ days: ["mon", "fri"] })).toBe("Every Monday, Friday");
});

async function planned(when: object = DAILY, max_total?: number) {
  setNow("2026-12-24T13:00");
  const { id, token } = await newUser();
  const call = await connect(token);
  await addToCart(id, { dish_id: "D0001", quantity: 1, replace_cart: false });
  const preview = await call("preview_schedule", { ...when, max_total });
  return { id, call, preview };
}
async function started(when?: object, max_total?: number) {
  const plan = await planned(when, max_total);
  const schedule = await plan.call("approve_schedule", { confirmation_id: plan.preview.confirmation_id });
  return { ...plan, schedule };
}
const runs = (id: string) =>
  getDb().select().from(scheduleRuns).where(eq(scheduleRuns.scheduleId, id));

test("a preview alone never orders", async () => {
  const { id, preview } = await planned();
  expect(preview).toMatchObject({ when: "Every day, ordered between 8:00 AM and 8:30 AM", total_today: 343, max_total: 343 });
  setNow("2026-12-25T08:05");
  await runDueSchedules();
  expect(await listOrders(id)).toEqual([]);
});

test("an approved plan orders every day, once a day", async () => {
  const { id } = await started();
  expect((await viewCart(id)).items).toEqual([]);
  setNow("2026-12-25T07:59");
  await runDueSchedules();
  expect(await listOrders(id)).toHaveLength(0);

  setNow("2026-12-25T08:10");
  // The live site and a test version may both look at the same moment.
  await Promise.all([runDueSchedules(), runDueSchedules(), runDueSchedules(id)]);
  await runDueSchedules();
  expect(await listOrders(id)).toMatchObject([{ total: 343, status: "PLACED" }]);

  setNow("2026-12-26T08:10");
  await runDueSchedules();
  expect(await listOrders(id)).toHaveLength(2);
});

test("a single order runs once and is then finished", async () => {
  const { id, call } = await started({ time: "20:00", date: "2026-12-24" });
  setNow("2026-12-24T20:01");
  await runDueSchedules();
  setNow("2026-12-25T20:01");
  await runDueSchedules();
  expect(await listOrders(id)).toHaveLength(1);
  expect((await call("list_schedules")).schedules[0]).toMatchObject({ status: "ended", next_order_at: null });
});

test.each([
  ["the restaurant closed", () => getDb().update(restaurants).set({ isOpen: false }).where(eq(restaurants.id, "R001")), /closed/],
  ["the price went over the limit", () => getDb().update(dishes).set({ price: 400 }).where(eq(dishes.id, "D0001")), /₹400.*₹343/],
  ["the user became allergic", (id: string) => getDb().update(profiles).set({ allergens: ["masala"] }).where(eq(profiles.userId, id)), /masala/i],
])("nothing is ordered when %s, and the reason is kept", async (_, change, reason) => {
  const { id, call } = await started();
  await change(id);
  setNow("2026-12-25T08:10");
  await runDueSchedules();
  expect(await listOrders(id)).toEqual([]);
  const { schedules } = await call("list_schedules");
  expect(schedules[0]).toMatchObject({ status: "active", recent_runs: [{ order_id: null }] });
  expect(schedules[0].recent_runs[0].problem).toMatch(reason);
});

test("a run that is hours late orders nothing", async () => {
  const { id, schedule } = await started();
  setNow("2026-12-25T11:00");
  await runDueSchedules();
  expect(await listOrders(id)).toEqual([]);
  expect(await runs(schedule.schedule_id)).toHaveLength(1);
});

test("pause, skip, resume and cancel", async () => {
  const { id, call, schedule } = await started();
  const { schedule_id } = schedule;
  const change = async (action: string) =>
    (await call("change_schedule", { schedule_id, action })).schedules;

  expect((await change("skip_next"))[0].next_order_at).toBe(at("2026-12-26T08:00").toISOString());
  expect((await change("pause"))[0]).toMatchObject({ status: "paused", next_order_at: null });
  setNow("2026-12-26T08:10");
  await runDueSchedules();
  expect(await listOrders(id)).toEqual([]);
  // Starting again plans the next day, and does not catch up on missed ones.
  expect((await change("resume"))[0].next_order_at).toBe(at("2026-12-27T08:00").toISOString());
  expect(await change("cancel")).toEqual([]);
  setNow("2026-12-27T08:10");
  await runDueSchedules();
  expect(await listOrders(id)).toEqual([]);
});

test("the address the user said yes to is used, even after moving", async () => {
  const { id } = await started();
  await getDb().update(profiles).set({ address: "Somewhere else" }).where(eq(profiles.userId, id));
  setNow("2026-12-25T08:10");
  await runDueSchedules();
  expect((await listOrders(id))[0].address).toBe("Test address, Bengaluru");
});

test("plans that cannot be approved", async () => {
  const { id, call, preview } = await planned();
  const code = async (args: object) => (await call("preview_schedule", { ...args })).error?.code;
  expect(await code({ time: "08:00", date: "2026-12-24" })).toBe("in_the_past");
  expect(await code({ time: "08:00", date: "2027-03-01" })).toBe("too_far_ahead");
  expect(await code({ ...DAILY, max_total: 100 })).toBe("over_limit");
  expect(await code({ time: "08:00" })).toBe("rejected_by_schema");
  await addToCart(id, { dish_id: "D0001", quantity: 6, replace_cart: false });
  expect(await code(DAILY)).toBe("too_large_to_schedule");

  // Ids of one kind never work for the other, for someone else, or too late.
  expect((await call("place_order", { confirmation_id: preview.confirmation_id })).error.code).toBe("invalid_confirmation");
  const stranger = await connect((await newUser()).token);
  expect((await stranger("approve_schedule", { confirmation_id: preview.confirmation_id })).error.code).toBe("invalid_confirmation");
  setNow("2026-12-24T13:11");
  expect((await call("approve_schedule", { confirmation_id: preview.confirmation_id })).error.code).toBe("invalid_confirmation");
});

test("one user cannot see or change another user's schedule", async () => {
  const { schedule } = await started();
  const stranger = await connect((await newUser()).token);
  expect((await stranger("list_schedules")).schedules).toEqual([]);
  expect((await stranger("change_schedule", { schedule_id: schedule.schedule_id, action: "cancel" })).error.code).toBe("schedule_not_found");
});

test("Genie cannot approve its own plan in the same answer", async () => {
  setNow("2026-12-24T13:00");
  const { id } = await newUser();
  const model = scriptedModel([
    { tool: "add_to_cart", input: { dish_id: "D0001" } },
    { tool: "preview_schedule", input: DAILY },
    (options) => ({
      tool: "approve_schedule",
      input: { confirmation_id: JSON.stringify(options.prompt).match(/sch_[\w-]+/)![0] },
    }),
    { text: "Shall I start it?" },
  ]);
  const result = await (await createGenie(id, [model])).generate({ prompt: "a dosa every day at 8" });
  expect(JSON.stringify(result.responseMessages)).toContain("wait_for_user");
  setNow("2026-12-25T08:10");
  await runDueSchedules();
  expect(await listOrders(id)).toEqual([]);
});
