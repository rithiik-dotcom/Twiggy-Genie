import { randomBytes } from "node:crypto";
import { inArray } from "drizzle-orm";
import type { Db } from "@/db/client";
import { confirmations, dishes, orderItems, orders } from "@/db/schema";

const HOUR_MS = 60 * 60_000;

/**
 * Dishes the demo profile can have, each order from one open restaurant. The
 * newest one is recent enough to report a missing dish, and the dosa comes
 * twice, so it is "the usual".
 */
const SAMPLES = [
  { hoursAgo: 15, items: { D1206: 1, D1201: 2 } },
  { hoursAgo: 3 * 24 + 2, items: { D2101: 1 } },
  { hoursAgo: 8 * 24 + 5, items: { D2101: 2, D2107: 1 } },
];
const RIDE_MINUTES = 12;

/** Past orders for a new demo guest, so there is something to look at. */
export async function addSampleOrders(tx: Db, userId: string, address: string) {
  const menu = await tx
    .select()
    .from(dishes)
    .where(inArray(dishes.id, SAMPLES.flatMap(({ items }) => Object.keys(items))));
  for (const { hoursAgo, items } of SAMPLES) {
    const lines = Object.entries(items).flatMap(([id, quantity]) => {
      const dish = menu.find((one) => one.id === id);
      return dish ? [{ dish, quantity }] : [];
    });
    if (lines.length === 0) continue;
    const placedAt = new Date(Date.now() - hoursAgo * HOUR_MS);
    const key = randomBytes(12).toString("base64url");
    const prepMinutes = Math.max(...lines.map(({ dish }) => dish.prepMinutes));
    // Every order belongs to a confirmation, so these get a used one too.
    await tx.insert(confirmations).values({
      id: `cnf_${key}`,
      userId,
      cartHash: "sample",
      expiresAt: placedAt,
      usedAt: placedAt,
    });
    await tx.insert(orders).values({
      id: `ord_${key}`,
      userId,
      restaurantId: lines[0].dish.restaurantId,
      confirmationId: `cnf_${key}`,
      address,
      total: lines.reduce((sum, { dish, quantity }) => sum + dish.price * quantity, 0),
      prepMinutes,
      etaMinutes: prepMinutes + RIDE_MINUTES,
      speed: 1,
      placedAt,
    });
    await tx.insert(orderItems).values(
      lines.map(({ dish, quantity }) => ({
        orderId: `ord_${key}`,
        dishId: dish.id,
        name: dish.name,
        price: dish.price,
        quantity,
      })),
    );
  }
}
