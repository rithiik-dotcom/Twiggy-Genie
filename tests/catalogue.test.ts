import { beforeAll, expect, test } from "vitest";
import { GET as menuRoute } from "@/app/api/restaurants/[id]/menu/route";
import { GET as searchRoute } from "@/app/api/restaurants/route";
import { getDb } from "@/db/client";
import { seed } from "@/db/seed";
import { DIETS } from "@/domain/food";
import { CITIES } from "@/domain/geo";
import { getMenu, searchInput, searchRestaurants } from "@/server/catalogue";
import { newUser, request } from "./helpers";
import { NextRequest } from "next/server";

beforeAll(async () => {
  await seed(getDb());
});

async function search(profile: object, filters: object = {}) {
  const user = await newUser(profile);
  return searchRestaurants(user.id, searchInput.parse(filters));
}
type Result = Awaited<ReturnType<typeof searchRestaurants>>;
const allDishes = (result: Result) =>
  result.restaurants.flatMap((restaurant) => restaurant.dishes);

test("the brief's example: spicy, under 300, 30 minutes, no peanuts, veg", async () => {
  const result = await search(
    { diet: "veg", allergens: ["peanut"] },
    { max_price: 300, max_eta_minutes: 30, min_spice: 3 },
  );
  const found = allDishes(result);
  expect(found.length).toBeGreaterThan(0);
  for (const dish of found) {
    expect(dish.veg_type).toBe("veg");
    expect(dish.allergens).not.toContain("peanut");
    expect(dish.price).toBeLessThanOrEqual(300);
    expect(dish.eta_minutes).toBeLessThanOrEqual(30);
    expect(dish.spice_level).toBeGreaterThanOrEqual(3);
  }
});

test.each(DIETS)("a %s user only finds dishes they can eat", async (diet) => {
  const found = allDishes(await search({ diet }, { limit: 20 }));
  const allowed = {
    veg: (d: (typeof found)[0]) => d.veg_type === "veg",
    jain: (d: (typeof found)[0]) => d.veg_type === "veg" && d.jain_friendly,
    eggetarian: (d: (typeof found)[0]) => d.veg_type !== "nonveg",
    nonveg: () => true,
  }[diet];
  expect(found.length).toBeGreaterThan(0);
  expect(found.every(allowed)).toBe(true);
});

test("cuisine, rating, words and sorting", async () => {
  const result = await search(
    { city: "Mumbai" },
    {
      query: "chicken biryanis",
      cuisine: "biryani",
      min_rating: 3.5,
      sort: "price",
    },
  );
  expect(result.total_restaurants).toBeGreaterThan(0);
  for (const restaurant of result.restaurants) {
    expect(restaurant.cuisine).toBe("Biryani");
    expect(restaurant.city).toBe("Mumbai");
    expect(restaurant.rating).toBeGreaterThanOrEqual(3.5);
  }
  const cheapest = result.restaurants.map(({ dishes }) => dishes[0].price);
  expect(cheapest).toEqual(cheapest.toSorted((a, b) => a - b));
  expect(allDishes(result).every((d) => d.name.includes("Chicken Biryani"))).toBe(true);
});

test("extra limits add to the profile and never loosen it", async () => {
  const stricter = await search({}, { diet: "veg", exclude_allergens: ["milk"] });
  expect(
    allDishes(stricter).every(
      (d) => d.veg_type === "veg" && !d.allergens.includes("dairy"),
    ),
  ).toBe(true);
  const looser = await search({ diet: "veg" }, { diet: "nonveg" });
  expect(allDishes(looser).every((d) => d.veg_type === "veg")).toBe(true);
});

test("dataset traps give an honest empty answer", async () => {
  const soy = await search(
    { diet: "veg", allergens: ["soy"], city: "Pune" },
    { cuisine: "Chinese" },
  );
  expect(soy.total_restaurants).toBe(0);
  expect(soy.no_match_reason).toContain("diet or allergies");
  const missing = await search({}, { query: "Spice House 7" });
  expect(missing).toMatchObject({
    total_restaurants: 0,
    closed_restaurants: [],
    no_match_reason: "Nothing open in Bengaluru matches these filters",
  });
});

test("an empty search offers real dishes the user can eat", async () => {
  const prawn = await search(
    { allergens: ["shellfish"], city: "Chennai" },
    { query: "prawn curry" },
  );
  expect(prawn.no_match_reason).toContain("diet or allergies");
  expect(prawn.alternatives).toHaveLength(5);
  expect(JSON.stringify(prawn.alternatives)).not.toMatch(/prawn|crab/i);

  const dessert = await search(
    { diet: "veg", allergens: ["tree_nut"], city: "Mumbai" },
    { cuisine: "Desserts", max_price: 150 },
  );
  for (const dish of dessert.alternatives as { price: number }[]) {
    expect(dish.price).toBeLessThanOrEqual(150);
  }
  expect((await search({}, { cuisine: "Chinese" })).alternatives).toEqual([]);
});

test("closed restaurants are not offered, but are named when asked for", async () => {
  const result = await search({}, { query: "Spice Junction 13" });
  expect(result.total_restaurants).toBe(0);
  expect(result.no_match_reason).toContain("closed");
  expect(result.closed_restaurants).toEqual([
    { id: "R013", name: "Spice Junction 13" },
  ]);
});

test("restaurant descriptions never reach the caller", async () => {
  for (const city of CITIES) {
    const result = await search({ city }, { limit: 20 });
    expect(JSON.stringify(result)).not.toContain("description");
  }
  const user = await newUser();
  const menu = await getMenu(user.id, "R007");
  expect(JSON.stringify(menu)).not.toContain("description");
});

test("the menu shows everything and says what is not for you", async () => {
  const { token } = await newUser({ diet: "veg", allergens: ["tree_nut"] });
  const response = await menuRoute(request("GET", { token }), {
    params: Promise.resolve({ id: "R001" }),
  });
  const { dishes } = await response.json();
  expect(dishes).toHaveLength(25);
  expect(dishes[0].not_for_you).toBeNull();
  expect(dishes[1].not_for_you).toContain("veg diet");
  expect(dishes[2].not_for_you).toContain("tree_nut");
});

test("HTTP search reads filters and rejects misspelled ones", async () => {
  const { token } = await newUser();
  const call = (query: string) =>
    searchRoute(
      new NextRequest(`http://localhost/api/restaurants?${query}`, {
        headers: { authorization: `Bearer ${token}` },
      }),
    );
  const good = await call("max_price=200&exclude_allergens=soy,milk&limit=3");
  expect(good.status).toBe(200);
  expect((await good.json()).restaurants).toHaveLength(3);
  expect((await call("max_prise=200")).status).toBe(400);
  expect((await call("max_price=cheap")).status).toBe(400);
});
