import { beforeAll, expect, test } from "vitest";
import { getDb } from "@/db/client";
import { seed } from "@/db/seed";
import { celebrationOn, FESTIVALS, festivalOn, seasonOn } from "@/domain/festivals";
import { CITIES } from "@/domain/geo";
import { requireProfile } from "@/server/profiles";
import { celebrationDishes } from "@/server/suggestions";
import catalogue from "../data/dishes.json";
import { newUser } from "./helpers";

beforeAll(async () => {
  await seed(getDb());
});

/** Noon in India. */
const day = (text: string) => new Date(`${text}T06:30:00Z`);
const titleOn = (text: string) => festivalOn(day(text))?.title ?? null;

test("Christmas counts down, is celebrated, and makes way for New Year", () => {
  expect(titleOn("2026-12-17")).toBeNull();
  expect(titleOn("2026-12-23")).toBe("Christmas is in 2 days");
  expect(titleOn("2026-12-24")).toBe("Christmas is tomorrow");
  expect(titleOn("2026-12-25")).toBe("Merry Christmas!");
  expect(titleOn("2026-12-27")).toBe("New Year is in 5 days");
  expect(titleOn("2026-12-31")).toBe("New Year is tomorrow");
  expect(titleOn("2027-01-01")).toBe("Happy New Year!");
  expect(titleOn("2027-01-03")).toBe("Happy New Year!");
  expect(titleOn("2027-01-04")).toBeNull();
});

test("the day changes at midnight in India, not in London", () => {
  expect(festivalOn(new Date("2026-12-24T18:29:00Z"))?.title).toBe("Christmas is tomorrow");
  expect(festivalOn(new Date("2026-12-24T18:31:00Z"))?.title).toBe("Merry Christmas!");
});

test("fixed days come back every year, days by the moon only where they are known", () => {
  expect(titleOn("2031-01-26")).toBe("Happy Republic Day!");
  expect(titleOn("2031-12-25")).toBe("Merry Christmas!");
  expect(titleOn("2027-10-29")).toBe("Happy Diwali!");
  expect(titleOn("2028-10-29")).toBeNull();
  // The moon may move Eid, so no exact countdown.
  expect(titleOn("2027-03-09")).toBe("Eid is almost here");
});

test("an ordinary day has its season, and every month has one", () => {
  expect(festivalOn(day("2027-07-07"))).toBeNull();
  expect(celebrationOn(day("2027-07-07")).id).toBe("monsoon");
  for (let month = 1; month <= 12; month++) {
    expect(seasonOn(day(`2027-${String(month).padStart(2, "0")}-05`)).title).toBeTruthy();
  }
});

test("only a known name can be looked at ahead of time", () => {
  const now = day("2026-12-25");
  expect(celebrationOn(now, "diwali").title).toBe("Happy Diwali!");
  expect(celebrationOn(now, "rain").id).toBe("christmas");
  expect(celebrationOn(now, "constructor").id).toBe("christmas");
});

test("every range is in order and every dish is on our menus", () => {
  const names = new Set(catalogue.map(({ name }) => name.replace(/ \(.*\)$/, "")));
  const seasons = ["winter", "summer", "monsoon", "autumn"].map((id) => celebrationOn(day("2027-07-07"), id));
  for (const { days } of FESTIVALS) {
    for (const [from, date, to] of days) {
      if (from.length > 5) expect([from, date, to]).toEqual([from, date, to].toSorted());
    }
  }
  for (const { id, dishes } of [...FESTIVALS, ...seasons]) {
    for (const dish of dishes) expect(names, `${id}: ${dish}`).toContain(dish);
  }
});

test("vegetarian festivals never show meat, fish or egg", () => {
  const kinds = new Map<string, Set<string>>();
  for (const { name, veg_type } of catalogue) {
    const base = name.replace(/ \(.*\)$/, "");
    kinds.set(base, (kinds.get(base) ?? new Set()).add(veg_type));
  }
  for (const id of ["ganesh-chaturthi", "janmashtami", "navratri", "dussehra", "diwali", "ugadi", "onam", "raksha-bandhan", "holi"]) {
    for (const dish of celebrationOn(day("2027-07-07"), id).dishes) {
      expect([...kinds.get(dish)!], `${id}: ${dish}`).toEqual(["veg"]);
    }
  }
});

test("festival dishes fit the diet, the allergies and the city", async () => {
  for (const city of CITIES) {
    const { id } = await newUser({ diet: "veg", allergens: ["dairy", "peanut"], city });
    const profile = await requireProfile(id);
    for (const { dishes } of FESTIVALS) {
      const found = await celebrationDishes(profile, dishes);
      for (const { dish } of found) {
        const safe = catalogue.some(
          ({ name, veg_type, allergens }) =>
            name.startsWith(dish) &&
            veg_type === "veg" &&
            !allergens.some((allergen) => ["dairy", "peanut"].includes(allergen)),
        );
        expect(safe, dish).toBe(true);
      }
    }
    const all = await celebrationDishes(profile, FESTIVALS[0].dishes);
    const [first] = all;
    if (all.length > 1) {
      expect((await celebrationDishes(profile, FESTIVALS[0].dishes, [first.dish]))[0].dish).not.toBe(first.dish);
    }
  }
});
