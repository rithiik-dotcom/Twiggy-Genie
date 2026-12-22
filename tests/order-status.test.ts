import { expect, test } from "vitest";
import { etaMinutes } from "@/domain/delivery";
import { orderProgress } from "@/domain/order-status";

const placedAt = new Date("2026-12-24T12:00:00Z");
const order = {
  placedAt,
  cancelledAt: null,
  prepMinutes: 20,
  etaMinutes: 35,
  speed: 5,
};
/** Simulated minutes after placing. */
const after = (minutes: number) =>
  new Date(placedAt.getTime() + (minutes * 60_000) / order.speed);

test.each([
  [0, "PLACED", true, 35],
  [2, "ACCEPTED", true, 33],
  [10, "PREPARING", false, 25],
  [20, "OUT_FOR_DELIVERY", false, 15],
  [35, "DELIVERED", false, 0],
  [500, "DELIVERED", false, 0],
])("after %i minutes the order is %s", (minutes, status, canCancel, left) => {
  expect(orderProgress(order, after(minutes))).toMatchObject({
    status,
    canCancel,
    minutesLeft: left,
  });
});

test("a cancelled order stops moving", () => {
  const cancelled = { ...order, cancelledAt: after(3) };
  const { status, timeline } = orderProgress(cancelled, after(500));
  expect(status).toBe("CANCELLED");
  expect(timeline.map((step) => step.status)).toEqual([
    "PLACED",
    "ACCEPTED",
    "CANCELLED",
  ]);
});

test("ETA is prep time plus a 25 km/h ride", () => {
  const here = { lat: 12.97, lng: 77.59 };
  const tenKmNorth = { lat: 12.97 + 10 / 111.195, lng: 77.59 };
  expect(etaMinutes(15, here, here)).toBe(16);
  expect(etaMinutes(15, here, tenKmNorth)).toBeGreaterThanOrEqual(39);
  expect(etaMinutes(15, here, tenKmNorth)).toBeLessThanOrEqual(40);
});
