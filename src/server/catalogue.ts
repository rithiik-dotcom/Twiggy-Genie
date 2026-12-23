import { and, asc, eq, gte, lte } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db/client";
import { dishes, restaurants } from "@/db/schema";
import { etaMinutes } from "@/domain/delivery";
import { dishProblem, type FoodRules } from "@/domain/dish-rules";
import { ALLERGENS, CUISINES, DIETS } from "@/domain/food";
import { cityInput, dietInput, knownAllergens } from "@/domain/profile";
import { HttpError } from "./http";
import { requireProfile, type Profile } from "./profiles";

type Restaurant = typeof restaurants.$inferSelect;
type Dish = typeof dishes.$inferSelect;

const DISHES_PER_RESTAURANT = 5;
const MAX_ALTERNATIVES = 5;

// Strict, so a misspelled filter is an error and never silently ignored.
export const searchInput = z.strictObject({
  city: cityInput
    .optional()
    .describe("Not needed: search always uses the city on the profile"),
  query: z
    .string()
    .max(100)
    .optional()
    .describe("Words from a dish, restaurant or cuisine name"),
  cuisine: z
    .string()
    .transform((value) => value.trim().toLowerCase())
    .pipe(z.enum(CUISINES.map((cuisine) => cuisine.toLowerCase())))
    .optional()
    .describe(`One of: ${CUISINES.join(", ")}`),
  diet: dietInput
    .optional()
    .describe(`One of: ${DIETS.join(", ")}. Applied on top of the profile`),
  exclude_allergens: knownAllergens
    .optional()
    .describe(`From: ${ALLERGENS.join(", ")}. Applied on top of the profile`),
  max_price: z.number().positive().optional().describe("Rupees per dish"),
  min_rating: z.number().min(0).max(5).optional().describe("Restaurant rating"),
  max_eta_minutes: z.number().positive().optional(),
  min_spice: z.number().int().min(0).max(5).optional(),
  max_spice: z.number().int().min(0).max(5).optional(),
  sort: z.enum(["rating", "price", "eta"]).default("rating"),
  limit: z.number().int().min(1).max(20).default(10),
});

const words = (text: string) => text.toLowerCase().match(/[a-z0-9]+/g) ?? [];

/** Every query word must start a word in the text. Numbers must match fully. */
function matches(query: string, ...texts: string[]) {
  const available = texts.flatMap(words);
  return words(query).every((word) => {
    if (/^\d+$/.test(word)) return available.includes(word);
    const singular = word.length > 3 ? word.replace(/s$/, "") : word;
    return available.some((candidate) => candidate.startsWith(singular));
  });
}

// The description is left out on purpose: some contain prompt injections, and
// none say anything the other fields do not.
const publicRestaurant = (restaurant: Restaurant) => ({
  id: restaurant.id,
  name: restaurant.name,
  city: restaurant.city,
  cuisine: restaurant.cuisine,
  rating: restaurant.rating,
  price_band: restaurant.priceBand,
  open_hours: restaurant.openHours,
  is_open: restaurant.isOpen,
});

const publicDish = (dish: Dish, restaurant: Restaurant, profile: Profile) => ({
  id: dish.id,
  name: dish.name,
  veg_type: dish.vegType,
  jain_friendly: dish.jainFriendly,
  spice_level: dish.spiceLevel,
  allergens: dish.allergens,
  price: dish.price,
  rating: dish.rating,
  eta_minutes: etaMinutes(dish.prepMinutes, restaurant, profile),
});

type FoundDish = ReturnType<typeof publicDish>;

const SORTS: Record<
  z.output<typeof searchInput>["sort"],
  (a: FoundDish, b: FoundDish) => number
> = {
  rating: (a, b) => b.rating - a.rating,
  price: (a, b) => a.price - b.price,
  eta: (a, b) => a.eta_minutes - b.eta_minutes,
};

/** Open restaurants in the user's city with dishes this user can eat. */
export async function searchRestaurants(
  userId: string,
  filters: z.output<typeof searchInput>,
) {
  const profile = await requireProfile(userId);
  if (filters.city && filters.city !== profile.city) {
    throw new HttpError(
      409,
      "out_of_area",
      `Your address is in ${profile.city}, so restaurants in ${filters.city} cannot deliver to you`,
    );
  }
  const { query = "", cuisine, diet, exclude_allergens = [] } = filters;
  const rows = await getDb()
    .select({ dish: dishes, restaurant: restaurants })
    .from(dishes)
    .innerJoin(restaurants, eq(restaurants.id, dishes.restaurantId))
    .where(
      and(
        eq(restaurants.city, profile.city),
        eq(restaurants.isOpen, true),
        gte(restaurants.rating, filters.min_rating ?? 0),
        gte(dishes.spiceLevel, filters.min_spice ?? 0),
        lte(dishes.spiceLevel, filters.max_spice ?? 5),
      ),
    )
    .orderBy(asc(dishes.id));

  const extraRules: FoodRules = {
    diet: diet ?? "nonveg",
    allergens: exclude_allergens,
  };
  const compare = SORTS[filters.sort];
  let unsafeMatches = 0;
  const others: { closeness: number; dish: FoundDish; restaurant: Restaurant }[] =
    [];
  const found = new Map<string, { restaurant: Restaurant; dishes: FoundDish[] }>();
  for (const { dish, restaurant } of rows) {
    if (dish.price > (filters.max_price ?? Infinity)) continue;
    const result = publicDish(dish, restaurant, profile);
    if (result.eta_minutes > (filters.max_eta_minutes ?? Infinity)) continue;

    const safe = !dishProblem(dish, profile) && !dishProblem(dish, extraRules);
    const sameCuisine = !cuisine || restaurant.cuisine.toLowerCase() === cuisine;
    if (
      !sameCuisine ||
      !matches(query, dish.name, restaurant.name, restaurant.cuisine)
    ) {
      if (safe) {
        const similar = words(query).some((word) => matches(word, dish.name));
        others.push({
          closeness: (cuisine && sameCuisine ? 2 : 0) + (similar ? 1 : 0),
          dish: result,
          restaurant,
        });
      }
      continue;
    }
    if (!safe) {
      unsafeMatches += 1;
      continue;
    }

    const group = found.get(restaurant.id) ?? { restaurant, dishes: [] };
    group.dishes.push(result);
    found.set(restaurant.id, group);
  }

  const groups = [...found.values()];
  for (const group of groups) group.dishes.sort(compare);
  groups.sort((a, b) =>
    filters.sort === "rating"
      ? b.restaurant.rating - a.restaurant.rating
      : compare(a.dishes[0], b.dishes[0]),
  );

  const closed = words(query).length
    ? await findClosed(profile.city, query)
    : [];

  return {
    /** What was applied to every result, so the agent can explain it. */
    your_profile: {
      city: profile.city,
      diet: profile.diet,
      allergens: profile.allergens,
      budget: profile.budget,
    },
    total_restaurants: groups.length,
    restaurants: groups.slice(0, filters.limit).map((group) => ({
      ...publicRestaurant(group.restaurant),
      matching_dishes: group.dishes.length,
      dishes: group.dishes.slice(0, DISHES_PER_RESTAURANT),
    })),
    /** So "order from X" can be answered with "X is closed", not "no such place". */
    closed_restaurants: closed,
    /** The true reason for an empty result, so the agent does not guess one. */
    no_match_reason:
      groups.length > 0
        ? null
        : unsafeMatches > 0
          ? `${unsafeMatches} dishes match, but all of them break the user's diet or allergies`
          : closed.length > 0
            ? "The restaurant is closed right now"
            : `Nothing open in ${profile.city} matches these filters`,
    /** Real dishes to offer after an empty search, so none are made up. */
    alternatives: groups.length > 0 ? [] : pickAlternatives(others, compare),
  };
}

/** The closest safe dishes, each name once. */
function pickAlternatives(
  others: { closeness: number; dish: FoundDish; restaurant: Restaurant }[],
  compare: (a: FoundDish, b: FoundDish) => number,
) {
  const picked = new Map<string, object>();
  const sorted = others.toSorted(
    (a, b) => b.closeness - a.closeness || compare(a.dish, b.dish),
  );
  for (const { dish, restaurant } of sorted) {
    // "Fish Fry (Large)" and "Fish Fry (Combo)" are one idea, not two.
    const name = dish.name.replace(/ \((Regular|Large|Combo|Special)\)$/, "");
    if (picked.has(name)) continue;
    picked.set(name, {
      dish_id: dish.id,
      name: dish.name,
      price: dish.price,
      restaurant: restaurant.name,
      cuisine: restaurant.cuisine,
      eta_minutes: dish.eta_minutes,
    });
    if (picked.size === MAX_ALTERNATIVES) break;
  }
  return [...picked.values()];
}

async function findClosed(city: string, query: string) {
  const closed = await getDb()
    .select({ id: restaurants.id, name: restaurants.name })
    .from(restaurants)
    .where(and(eq(restaurants.city, city), eq(restaurants.isOpen, false)));
  return closed.filter(({ name }) => matches(query, name));
}

/** The full menu. Dishes the user cannot have say why. */
export async function getMenu(userId: string, restaurantId: string) {
  const profile = await requireProfile(userId);
  const db = getDb();
  const [restaurant] = await db
    .select()
    .from(restaurants)
    .where(eq(restaurants.id, restaurantId));
  if (!restaurant) {
    throw new HttpError(404, "restaurant_not_found", "No such restaurant");
  }
  const menu = await db
    .select()
    .from(dishes)
    .where(eq(dishes.restaurantId, restaurantId))
    .orderBy(asc(dishes.id));
  return {
    restaurant: publicRestaurant(restaurant),
    delivers_to_you: restaurant.city === profile.city,
    dishes: menu.map((dish) => ({
      ...publicDish(dish, restaurant, profile),
      not_for_you: dishProblem(dish, profile)?.message ?? null,
    })),
  };
}
