import { eq } from "drizzle-orm";
import { beforeAll, expect, test } from "vitest";
import { POST as addDish } from "@/app/api/cart/route";
import { POST as previewRoute } from "@/app/api/orders/preview/route";
import { POST as placeRoute } from "@/app/api/orders/route";
import { getDb } from "@/db/client";
import { restaurants } from "@/db/schema";
import { seed } from "@/db/seed";
import { withAsk } from "@/domain/ask";
import { CITIES } from "@/domain/geo";
import { requireProfile } from "@/server/profiles";
import { mealTime, suggestDishes } from "@/server/suggestions";
import { newUser, request } from "./helpers";

// D0001 is Mysore Masala Dosa at R001, "Chaat Hub 1", in Bengaluru.
const DISH = "D0001";
const EVENING = new Date("2026-12-23T14:30:00Z"); // 8 PM in India

beforeAll(async () => {
  await seed(getDb());
});

const suggest = async (id: string, now = EVENING) =>
  suggestDishes(id, await requireProfile(id), now);

async function order(token: string) {
  await addDish(request("POST", { token, body: { dish_id: DISH } }));
  const preview = await (await previewRoute(request("POST", { token }))).json();
  const { confirmation_id } = preview;
  await placeRoute(request("POST", { token, body: { confirmation_id } }));
}

test("meal times follow the clock in India", () => {
  expect(mealTime(new Date("2026-12-23T02:00:00Z")).meal).toBe("morning"); // 7:30 AM
  expect(mealTime(new Date("2026-12-23T07:30:00Z")).meal).toBe("lunch"); // 1 PM
  expect(mealTime(new Date("2026-12-23T11:30:00Z")).meal).toBe("evening"); // 5 PM
  expect(mealTime(EVENING).meal).toBe("dinner");
  expect(mealTime(new Date("2026-12-23T19:30:00Z")).meal).toBe("late"); // 1 AM
});

test("only dishes that fit the diet and allergies are suggested", async () => {
  const meat = await newUser({ city: "Hyderabad" });
  expect((await suggest(meat.id)).map(({ dish }) => dish)).toContain(
    "Hyderabadi Chicken Biryani",
  );
  for (const city of CITIES) {
    const { id } = await newUser({ diet: "veg", allergens: ["dairy"], city });
    for (const { dish } of await suggest(id)) {
      expect(dish).not.toMatch(/chicken|paneer|butter|makhani/i);
    }
  }
});

test("a dish becomes the usual after two orders, while its restaurant is open", async () => {
  const { id, token } = await newUser();
  await order(token);
  expect((await suggest(id))[0].title).not.toMatch(/usual/);
  await order(token);
  expect((await suggest(id))[0]).toEqual({
    dish: "Mysore Masala Dosa",
    title: "Your usual Mysore Masala Dosa",
    ask: "Order one Mysore Masala Dosa from Chaat Hub 1",
  });

  const setOpen = (isOpen: boolean) =>
    getDb().update(restaurants).set({ isOpen }).where(eq(restaurants.id, "R001"));
  await setOpen(false);
  expect((await suggest(id))[0].title).not.toMatch(/usual/);
  await setOpen(true);
});

test("what was typed on the home page survives in the address", () => {
  expect(withAsk("/signup", "dosa & chai")).toBe("/signup?ask=dosa%20%26%20chai");
  expect(withAsk("/signup", " ")).toBe("/signup");
  expect(withAsk("/signup", undefined)).toBe("/signup");
});
