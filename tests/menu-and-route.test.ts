import { expect, test } from "vitest";
import { deliveryRoute, rideShare, spotAlong } from "@/domain/delivery-route";
import { filterMenu, usefulFilters } from "@/domain/menu-filter";
import { orderProgress } from "@/domain/order-status";
import restaurants from "../data/restaurants.json";

const dish = (name: string, price: number, spice_level: number, rating = 4, eta_minutes = 40) => ({
  name,
  price,
  spice_level,
  rating,
  eta_minutes,
});
const menu = [
  dish("Masala Dosa", 272, 3, 4.6),
  dish("Masala Dosa (Large)", 340, 3),
  dish("Idli Sambar", 120, 0, 4, 25),
];
const names = (dishes: { name: string }[]) => dishes.map(({ name }) => name);

test("menu search takes the start of words, in any order", () => {
  expect(names(filterMenu(menu, "dosas mas", []))).toEqual(["Masala Dosa", "Masala Dosa (Large)"]);
  expect(filterMenu(menu, "pizza", [])).toEqual([]);
  expect(filterMenu(menu, "  ", [])).toHaveLength(3);
});

test("quick filters add up, and only useful ones are offered", () => {
  expect(names(filterMenu(menu, "masala", ["Under ₹300"]))).toEqual(["Masala Dosa"]);
  expect(filterMenu(menu, "", ["Not spicy", "Rated 4.5 and up"])).toEqual([]);
  expect(usefulFilters(menu)).toHaveLength(4);
  expect(usefulFilters(menu.slice(1, 2))).toEqual([]);
});

test("every route goes along streets, from the restaurant to another place", () => {
  for (const { id } of restaurants) {
    const route = deliveryRoute(id);
    expect(deliveryRoute(id)).toEqual(route);
    for (const [i, to] of route.slice(1).entries()) {
      const from = route[i];
      expect((from.x === to.x) !== (from.y === to.y)).toBe(true);
    }
    expect(spotAlong(route, 0)).toEqual(route[0]);
    expect(spotAlong(route, 1)).toEqual(route.at(-1));
  }
});

test("the rider follows the order clock, also when the device clock is wrong", () => {
  const placedAt = new Date("2026-12-23T10:00:00Z");
  const times = { placedAt, cancelledAt: null, prepMinutes: 20, etaMinutes: 40, speed: 5 };
  const shareAt = (realMinutes: number, clockError = 0) => {
    const now = new Date(placedAt.getTime() + realMinutes * 60_000);
    const { minutesLeft, timeline } = orderProgress(times, now);
    const order = {
      eta_minutes: times.etaMinutes,
      minutes_left: minutesLeft,
      timeline: timeline.map(({ status, at }) => ({ status, at: at.toISOString() })),
    };
    return rideShare(order, times.speed, new Date(now.getTime() + clockError * 60_000));
  };
  expect(shareAt(3)).toBeNull();
  expect(shareAt(4)).toBe(0);
  expect(shareAt(6)).toBeCloseTo(0.5);
  expect(shareAt(8)).toBe(1);
  expect(shareAt(6, 30)).toBeCloseTo(0.6);
  expect(shareAt(6, -30)).toBeCloseTo(0.5);
});
