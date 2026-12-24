import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db/client";
import { cartItems, dishes, restaurants } from "@/db/schema";
import { dishProblem } from "@/domain/dish-rules";
import { clearCart, lineProblem, lockUser, viewCart } from "./carts";
import { HttpError } from "./http";
import { listOrders, listProblems, trackOrder } from "./orders";
import { requireProfile, type Profile } from "./profiles";

type PastOrders = Awaited<ReturnType<typeof listOrders>>;

/** Every dish this user could order right now: open, in their city and safe. */
export async function orderableDishes(profile: Profile) {
  const rows = await getDb()
    .select({ dish: dishes })
    .from(dishes)
    .innerJoin(restaurants, eq(restaurants.id, dishes.restaurantId))
    .where(and(eq(restaurants.city, profile.city), eq(restaurants.isOpen, true)));
  return rows.map(({ dish }) => dish).filter((dish) => !dishProblem(dish, profile));
}

/** The dish ordered in the most separate orders, once there are at least two. */
export function findUsual(history: PastOrders, orderable: ReadonlySet<string>) {
  const counts = new Map<
    string,
    { dish_id: string; name: string; restaurant: string; times_ordered: number }
  >();
  for (const order of history) {
    if (order.status === "CANCELLED") continue;
    for (const { dish_id, name } of order.items) {
      if (!orderable.has(dish_id)) continue;
      const seen = counts.get(dish_id);
      if (seen) seen.times_ordered += 1;
      else {
        counts.set(dish_id, {
          dish_id,
          name,
          restaurant: order.restaurant.name,
          times_ordered: 1,
        });
      }
    }
  }
  const [top] = [...counts.values()].sort((a, b) => b.times_ordered - a.times_ordered);
  return top && top.times_ordered >= 2 ? top : null;
}

/** What an assistant needs for "my usual" or "the same as last time". */
export async function orderHistory(userId: string) {
  const profile = await requireProfile(userId);
  const [history, problems, safe] = await Promise.all([
    listOrders(userId),
    listProblems(userId),
    orderableDishes(profile),
  ]);
  const orderable = new Set(safe.map(({ id }) => id));
  return {
    usual: findUsual(history, orderable),
    orders: history.map((order) => ({
      order_id: order.order_id,
      placed_at: order.timeline[0].at,
      status: order.status,
      restaurant: order.restaurant,
      items: order.items.map((item) => ({
        ...item,
        // The diet, the allergies or the restaurant may have changed since.
        can_order_now: orderable.has(item.dish_id),
        refunded_quantity: problems
          .filter((one) => one.order_id === order.order_id && one.dish_id === item.dish_id)
          .reduce((sum, { quantity }) => sum + quantity, 0),
      })),
      total: order.total,
    })),
  };
}

/**
 * Fills the cart with the dishes of an old order, at today's prices. What the
 * user can no longer have is left out and named. Nothing is ordered yet.
 */
export async function reorder(userId: string, orderId: string) {
  return getDb().transaction(async (tx) => {
    await lockUser(tx, userId);
    const profile = await requireProfile(userId, tx);
    const order = await trackOrder(userId, orderId, tx);
    const lines = await tx
      .select({ dish: dishes, restaurant: restaurants })
      .from(dishes)
      .innerJoin(restaurants, eq(restaurants.id, dishes.restaurantId))
      .where(
        inArray(
          dishes.id,
          order.items.map(({ dish_id }) => dish_id),
        ),
      );
    const checked = lines.map((line) => ({ dish: line.dish, problem: lineProblem(line, profile) }));
    const available = checked.filter(({ problem }) => !problem);
    if (available.length === 0) {
      throw new HttpError(
        409,
        "nothing_available",
        checked[0]?.problem?.message ?? "These dishes are no longer on the menu",
      );
    }
    await clearCart(tx, userId);
    await tx.insert(cartItems).values(
      available.map(({ dish }) => ({
        userId,
        dishId: dish.id,
        quantity: order.items.find(({ dish_id }) => dish_id === dish.id)!.quantity,
      })),
    );
    return {
      cart: await viewCart(userId, tx),
      left_out: checked.flatMap(({ dish, problem }) =>
        problem ? [`${dish.name}: ${problem.message}`] : [],
      ),
    };
  });
}
