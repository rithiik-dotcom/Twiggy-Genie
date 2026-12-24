import { findUsual, orderableDishes } from "./history";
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
  const [safe, history] = await Promise.all([
    orderableDishes(profile),
    listOrders(userId),
  ]);
  const cheapest = new Map<string, number>();
  for (const dish of safe) {
    const name = withoutSize(dish.name);
    cheapest.set(name, Math.min(dish.price, cheapest.get(name) ?? Infinity));
  }

  const suggestions: Suggestion[] = [];
  const usual = findUsual(history, new Set(safe.map(({ id }) => id)));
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
