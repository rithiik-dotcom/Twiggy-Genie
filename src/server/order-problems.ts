import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db/client";
import { orderProblems } from "@/db/schema";
import { canReport, PROBLEMS, REPORT_WITHIN_HOURS } from "@/domain/order-problems";
import { lockUser } from "./carts";
import { HttpError } from "./http";
import { trackOrder } from "./orders";
import { addWalletEntry } from "./wallet";

export const reportProblemInput = z.object({
  order_id: z.string().max(100),
  items: z
    .array(
      z.object({
        dish_id: z.string().max(20),
        quantity: z.number().int().min(1).max(50).describe("How many were missing or wrong"),
        problem: z.enum(PROBLEMS),
      }),
    )
    .min(1)
    .max(20),
});

/**
 * Records missing or wrong dishes and refunds them into the demo wallet. The
 * refund is always what was paid for those dishes in that order, and each one is refunded once, so nobody can
 * talk an assistant into giving more. No real money moves.
 */
export async function reportProblem(
  userId: string,
  { order_id, items }: z.output<typeof reportProblemInput>,
) {
  return getDb().transaction(async (tx) => {
    // Two reports at once wait here, so the second one sees the first.
    await lockUser(tx, userId);
    const order = await trackOrder(userId, order_id, tx);
    if (order.status !== "DELIVERED") {
      throw new HttpError(409, "not_delivered", "This order has not been delivered");
    }
    if (!canReport(order)) {
      throw new HttpError(
        409,
        "too_late_to_report",
        `Problems can be reported for ${REPORT_WITHIN_HOURS} hours after delivery`,
      );
    }

    const earlier = await tx
      .select()
      .from(orderProblems)
      .where(eq(orderProblems.orderId, order.order_id));
    // With a voucher they paid less, so each dish gives back its part of that.
    const paid = order.total - (order.payment?.discount ?? 0);
    const refunded = new Map<string, number>();
    for (const { dishId, quantity } of earlier) {
      refunded.set(dishId, (refunded.get(dishId) ?? 0) + quantity);
    }

    const accepted = items.map(({ dish_id, quantity, problem }) => {
      const bought = order.items.find((item) => item.dish_id === dish_id);
      if (!bought) {
        throw new HttpError(404, "not_in_order", `${dish_id} was not in this order`);
      }
      const before = refunded.get(dish_id) ?? 0;
      if (before + quantity > bought.quantity) {
        throw new HttpError(
          409,
          before > 0 ? "already_refunded" : "too_many",
          `The order had ${bought.quantity} × ${bought.name}, and ${before} already refunded`,
        );
      }
      refunded.set(dish_id, before + quantity);
      return { dish_id, name: bought.name, quantity, problem, refund: Math.floor((bought.price * quantity * paid) / order.total) };
    });
    await tx.insert(orderProblems).values(
      accepted.map(({ dish_id, quantity, problem, refund }) => ({
        orderId: order.order_id,
        dishId: dish_id,
        quantity,
        problem,
        refund,
      })),
    );
    const refund = accepted.reduce((sum, one) => sum + one.refund, 0);
    await addWalletEntry(tx, {
      userId,
      orderId: order.order_id,
      kind: "refund",
      amount: refund,
      note: `${accepted.map(({ name, quantity, problem }) => `${quantity} × ${name} ${problem}`).join(", ")}. ${order.restaurant.name}`,
    });
    return {
      order_id: order.order_id,
      restaurant: order.restaurant,
      items: accepted,
      refund,
      note: "Demo refund: it is in the Twiggy Wallet now, and no real money moves",
    };
  });
}
