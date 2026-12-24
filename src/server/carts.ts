import { and, asc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb, type Db } from "@/db/client";
import { cartItems, dishes, restaurants, users } from "@/db/schema";
import { etaMinutes } from "@/domain/delivery";
import { dishProblem } from "@/domain/dish-rules";
import { normalizeAllergens } from "@/domain/food";
import { HttpError } from "./http";
import { requireProfile, type Profile } from "./profiles";

const MAX_QUANTITY = 50;

export const addToCartInput = z.object({
  dish_id: z.string().max(20),
  quantity: z.number().int().min(1).max(MAX_QUANTITY).default(1),
  replace_cart: z
    .boolean()
    .default(false)
    .describe("Empty a cart from another restaurant first"),
});

export const setQuantityInput = z.strictObject({
  dish_id: z.string().max(20),
  quantity: z
    .number()
    .int()
    .min(0)
    .max(MAX_QUANTITY)
    .describe("The new quantity. 0 removes the dish"),
});

type Line = {
  dish: typeof dishes.$inferSelect;
  restaurant: typeof restaurants.$inferSelect;
};

/** Every reason a dish cannot be ordered. Runs on add, preview and place. */
export function lineProblem({ dish, restaurant }: Line, profile: Profile) {
  if (restaurant.city !== profile.city) {
    return {
      code: "out_of_area",
      message: `${restaurant.name} is in ${restaurant.city} and does not deliver to ${profile.city}`,
    };
  }
  if (!restaurant.isOpen) {
    return {
      code: "restaurant_closed",
      message: `${restaurant.name} is closed right now`,
    };
  }
  return dishProblem(dish, profile);
}

export function assertOrderable(line: Line, profile: Profile) {
  const problem = lineProblem(line, profile);
  if (problem) throw new HttpError(409, problem.code, problem.message);
}

/** Makes one user's cart and order changes run one at a time. */
export async function lockUser(tx: Db, userId: string) {
  await tx
    .select({ id: users.id })
    .from(users)
    .where(eq(users.id, userId))
    .for("update");
}

export async function loadCart(db: Db, userId: string, profile: Profile) {
  const lines = await db
    .select({
      quantity: cartItems.quantity,
      dish: dishes,
      restaurant: restaurants,
    })
    .from(cartItems)
    .innerJoin(dishes, eq(dishes.id, cartItems.dishId))
    .innerJoin(restaurants, eq(restaurants.id, dishes.restaurantId))
    .where(eq(cartItems.userId, userId))
    .orderBy(asc(cartItems.createdAt), asc(dishes.id));

  return summarise(lines, profile);
}

type Place = Pick<Profile, "lat" | "lng">;

/** Works out the total and the delivery time for dishes of one restaurant. */
export function summarise(lines: (Line & { quantity: number })[], to: Place) {
  const restaurant = lines.at(0)?.restaurant ?? null;
  const prepMinutes = Math.max(0, ...lines.map(({ dish }) => dish.prepMinutes));
  return {
    lines,
    restaurant,
    prepMinutes,
    etaMinutes: restaurant && etaMinutes(prepMinutes, restaurant, to),
    total: lines.reduce((sum, line) => sum + line.dish.price * line.quantity, 0),
  };
}

export type LoadedCart = Awaited<ReturnType<typeof loadCart>>;

export function publicCart(cart: LoadedCart, profile: Profile) {
  const { unknown } = normalizeAllergens(profile.allergens);
  return {
    restaurant: cart.restaurant && {
      id: cart.restaurant.id,
      name: cart.restaurant.name,
    },
    items: cart.lines.map((line) => ({
      dish_id: line.dish.id,
      name: line.dish.name,
      price: line.dish.price,
      quantity: line.quantity,
      line_total: line.dish.price * line.quantity,
      /** Set when the profile or restaurant changed after the dish was added. */
      problem: lineProblem(line, profile)?.message ?? null,
    })),
    total: cart.total,
    eta_minutes: cart.etaMinutes,
    budget: profile.budget,
    /** Things the user must be told before they agree to this cart. */
    warnings: [
      ...(profile.budget !== null && cart.total > profile.budget
        ? [
            `This is ₹${cart.total - profile.budget} over the usual budget of ₹${profile.budget}`,
          ]
        : []),
      ...unknown.map(
        (allergen) =>
          `Twiggy has no allergen data about ${allergen}. It can only check dish names for it`,
      ),
    ],
  };
}

export async function viewCart(userId: string, db: Db = getDb()) {
  const profile = await requireProfile(userId, db);
  return publicCart(await loadCart(db, userId, profile), profile);
}

export async function clearCart(db: Db, userId: string) {
  await db.delete(cartItems).where(eq(cartItems.userId, userId));
}

export async function addToCart(
  userId: string,
  input: z.output<typeof addToCartInput>,
) {
  return getDb().transaction(async (tx) => {
    await lockUser(tx, userId);
    const profile = await requireProfile(userId, tx);
    const [line] = await tx
      .select({ dish: dishes, restaurant: restaurants })
      .from(dishes)
      .innerJoin(restaurants, eq(restaurants.id, dishes.restaurantId))
      .where(eq(dishes.id, input.dish_id));
    if (!line) throw new HttpError(404, "dish_not_found", "No such dish");
    assertOrderable(line, profile);

    const { restaurant, lines } = await loadCart(tx, userId, profile);
    if (restaurant && restaurant.id !== line.restaurant.id) {
      if (!input.replace_cart) {
        throw new HttpError(
          409,
          "different_restaurant",
          `Your cart has dishes from ${restaurant.name}. An order comes from one restaurant, so empty the cart to switch`,
        );
      }
      await clearCart(tx, userId);
    }

    const inCart = lines.find(({ dish }) => dish.id === line.dish.id);
    if ((inCart?.quantity ?? 0) + input.quantity > MAX_QUANTITY) {
      throw new HttpError(
        409,
        "too_many",
        `You can order at most ${MAX_QUANTITY} of one dish`,
      );
    }
    await tx
      .insert(cartItems)
      .values({ userId, dishId: line.dish.id, quantity: input.quantity })
      .onConflictDoUpdate({
        target: [cartItems.userId, cartItems.dishId],
        set: { quantity: sql`${cartItems.quantity} + excluded.quantity` },
      });
    return viewCart(userId, tx);
  });
}

export async function setQuantity(
  userId: string,
  { dish_id, quantity }: z.output<typeof setQuantityInput>,
) {
  return getDb().transaction(async (tx) => {
    await lockUser(tx, userId);
    const item = and(
      eq(cartItems.userId, userId),
      eq(cartItems.dishId, dish_id),
    );
    const changed =
      quantity === 0
        ? await tx.delete(cartItems).where(item).returning()
        : await tx.update(cartItems).set({ quantity }).where(item).returning();
    if (changed.length === 0) {
      throw new HttpError(404, "not_in_cart", "That dish is not in your cart");
    }
    return viewCart(userId, tx);
  });
}
