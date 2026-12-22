import { count, eq } from "drizzle-orm";
import { expect, test } from "vitest";
import { getDb } from "@/db/client";
import { dishes, restaurants } from "@/db/schema";
import { seed } from "@/db/seed";

test("imports the whole dataset, keeps ids, and can run twice", async () => {
  const db = getDb();
  await seed(db);
  await db.update(dishes).set({ price: 1 }).where(eq(dishes.id, "D0001"));
  await seed(db);

  const [restaurantCount] = await db.select({ n: count() }).from(restaurants);
  const [dishCount] = await db.select({ n: count() }).from(dishes);
  const [closed] = await db
    .select({ n: count() })
    .from(restaurants)
    .where(eq(restaurants.isOpen, false));
  expect([restaurantCount.n, dishCount.n, closed.n]).toEqual([120, 3000, 9]);

  const [dish] = await db.select().from(dishes).where(eq(dishes.id, "D0003"));
  expect(dish).toEqual({
    id: "D0003",
    restaurantId: "R001",
    name: "Rava Upma",
    vegType: "veg",
    jainFriendly: true,
    spiceLevel: 1,
    allergens: ["gluten", "tree_nut"],
    price: 343,
    prepMinutes: 10,
    rating: 4.6,
  });
  const [first] = await db.select().from(dishes).where(eq(dishes.id, "D0001"));
  expect(first.price).toBe(343);
});
