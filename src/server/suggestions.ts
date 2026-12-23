import { and, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { dishes, restaurants } from "@/db/schema";
import { dishProblem } from "@/domain/dish-rules";
import { listOrders } from "./orders";
import type { Profile } from "./profiles";

export type Suggestion = { dish: string; title: string; ask: string };

const IDEAS = {
  morning: ["Masala Dosa", "Idli Sambar", "Aloo Paratha", "Rava Upma", "Medu Vada", "Vada Pav"],
  lunch: ["Veg Thali", "Hyderabadi Chicken Biryani", "Paneer Biryani", "Lemon Rice", "Chole Bhature", "Quinoa Salad"],
  evening: ["Pani Puri", "Bhel Puri", "Vada Pav", "Pav Bhaji", "Chicken Kathi Roll", "Gulab Jamun"],
  dinner: ["Butter Chicken", "Paneer Butter Masala", "Hyderabadi Chicken Biryani", "Dal Makhani", "Veg Hakka Noodles", "Masala Dosa"],
  late: ["Chicken Kathi Roll", "Veg Hakka Noodles", "Pav Bhaji", "Idli Sambar", "Gulab Jamun", "Dal Makhani"],
};
/** Heads the ideas, so it is clear why these dishes and not others. */
export const MEAL_TITLES: Record<keyof typeof IDEAS, string> = {
  morning: "Good for breakfast",
  lunch: "Good for lunch",
  evening: "Good for an evening snack",
  dinner: "Good for dinner",
  late: "Good for a late bite",
};
const COUNT = 4;

/** All six cities are in India, so the server knows what time it is for them. */
const hourInIndia = (now: Date) =>
  Number(
    new Intl.DateTimeFormat("en", {
      hour: "2-digit",
      hourCycle: "h23",
      timeZone: "Asia/Kolkata",
    }).format(now),
  );

export function mealTime(now: Date) {
  const hour = hourInIndia(now);
  if (hour >= 5 && hour < 11) return { meal: "morning", greeting: "Good morning" } as const;
  if (hour >= 11 && hour < 16) return { meal: "lunch", greeting: "Good afternoon" } as const;
  if (hour >= 16 && hour < 19) return { meal: "evening", greeting: "Good evening" } as const;
  if (hour >= 19 && hour < 23) return { meal: "dinner", greeting: "Good evening" } as const;
  return { meal: "late", greeting: "Hello" } as const;
}

const withoutSize = (name: string) => name.replace(/ \(.*\)$/, "");

/**
 * What to offer before the user has typed anything: the dish they order most,
 * then dishes for this time of day. Only dishes that are open, in their city
 * and safe for them are offered.
 */
export async function suggestDishes(
  userId: string,
  profile: Profile,
  now = new Date(),
): Promise<Suggestion[]> {
  const [rows, history] = await Promise.all([
    getDb()
      .select({ dish: dishes })
      .from(dishes)
      .innerJoin(restaurants, eq(restaurants.id, dishes.restaurantId))
      .where(and(eq(restaurants.city, profile.city), eq(restaurants.isOpen, true))),
    listOrders(userId),
  ]);
  const safe = rows.filter(({ dish }) => !dishProblem(dish, profile));
  const safeIds = new Set(safe.map(({ dish }) => dish.id));
  const cheapest = new Map<string, number>();
  for (const { dish } of safe) {
    const name = withoutSize(dish.name);
    cheapest.set(name, Math.min(dish.price, cheapest.get(name) ?? Infinity));
  }

  const suggestions: Suggestion[] = [];
  const usual = findUsual(history, safeIds);
  if (usual) {
    suggestions.push({
      dish: usual.name,
      title: `Your usual ${withoutSize(usual.name)}`,
      ask: `Order one ${usual.name} from ${usual.restaurant}`,
    });
  }
  for (const name of IDEAS[mealTime(now).meal]) {
    const price = cheapest.get(name);
    if (price === undefined || (usual && withoutSize(usual.name) === name)) continue;
    // Rounded up to the next 50, so at least one real dish fits the limit.
    const limit = Math.ceil(price / 50) * 50;
    suggestions.push({
      dish: name,
      title: `${name} under ₹${limit}`,
      ask: `Get me ${name} under ₹${limit}`,
    });
  }
  return suggestions.slice(0, COUNT);
}

/** The dish ordered in the most separate orders, once there are at least two. */
function findUsual(
  history: Awaited<ReturnType<typeof listOrders>>,
  safeIds: Set<string>,
) {
  const counts = new Map<string, { name: string; restaurant: string; times: number }>();
  for (const order of history) {
    if (order.status === "CANCELLED") continue;
    for (const item of order.items) {
      if (!safeIds.has(item.dish_id)) continue;
      const seen = counts.get(item.dish_id);
      if (seen) seen.times += 1;
      else {
        counts.set(item.dish_id, {
          name: item.name,
          restaurant: order.restaurant.name,
          times: 1,
        });
      }
    }
  }
  const [top] = [...counts.values()].sort((a, b) => b.times - a.times);
  return top && top.times >= 2 ? top : undefined;
}
