import { createHash, randomBytes } from "node:crypto";
import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import { z } from "zod";
import { getDb, type Db } from "@/db/client";
import { confirmations, orderItems, orderProblems, orders, restaurants } from "@/db/schema";
import { canReport } from "@/domain/order-problems";
import { DEFAULT_PAYMENT, type Payment } from "@/domain/payment";
import { orderProgress } from "@/domain/order-status";
import {
  assertOrderable,
  clearCart,
  loadCart,
  lockUser,
  publicCart,
  type LoadedCart,
} from "./carts";
import { HttpError } from "./http";
import { requireProfile, type Profile } from "./profiles";
import { addWalletEntry, choicesOf, payInput, priceOrder, returnPayment, type PayInput } from "./wallet";

const CONFIRMATION_LIFETIME_MS = 10 * 60 * 1000;
const RECENT_ORDERS = 20;
/** Orders above this many rupees need a second yes. */
export const SECOND_CONFIRMATION_ABOVE = 2000;

export const previewOrderInput = payInput.extend({
  max_total: z
    .number()
    .positive()
    .optional()
    .describe(
      "The most the user said they will pay, in rupees. The preview fails above it",
    ),
});

export const placeOrderInput = z.object({
  confirmation_id: z.string().max(100),
});

/** The web page can still change how to pay. Assistants say it at the preview. */
export const checkoutInput = placeOrderInput.extend({
  payment_method: payInput.shape.payment_method,
});

export const rateOrderInput = z.object({ stars: z.number().int().min(1).max(5) });

export const newId = (prefix: string) =>
  `${prefix}_${randomBytes(12).toString("base64url")}`;

/** Simulated minutes per real minute. 5 delivers a 30 minute order in 6. */
export function simulatorSpeed() {
  return z.coerce.number().positive().parse(process.env.ORDER_SPEED || 5);
}

/** Changes if the dishes, quantities, prices or delivery address change. */
function hashCart(cart: LoadedCart, { address, lat, lng }: Profile) {
  const lines = cart.lines
    .map(({ dish, quantity }) => [dish.id, quantity, dish.price])
    .sort();
  return createHash("sha256")
    .update(JSON.stringify([lines, address, lat, lng]))
    .digest("hex");
}

/** Saves the order and its dishes. The caller has made every check. */
export async function insertOrder(
  tx: Db,
  cart: LoadedCart & { restaurant: NonNullable<LoadedCart["restaurant"]>; etaMinutes: number },
  order: {
    userId: string;
    confirmationId: string;
    address: string;
    placedAt: Date;
  },
  { method, voucher, discount, to_pay }: Payment,
) {
  const id = newId("ord");
  await tx.insert(orders).values({
    ...order,
    paymentMethod: method,
    voucher,
    discount,
    id,
    restaurantId: cart.restaurant.id,
    total: cart.total,
    prepMinutes: cart.prepMinutes,
    etaMinutes: cart.etaMinutes,
    speed: simulatorSpeed(),
  });
  await tx.insert(orderItems).values(
    cart.lines.map(({ dish, quantity }) => ({
      orderId: id,
      dishId: dish.id,
      name: dish.name,
      price: dish.price,
      quantity,
    })),
  );
  if (method === "wallet") {
    await addWalletEntry(tx, {
      userId: order.userId,
      orderId: id,
      kind: "paid",
      amount: -to_pay,
      note: cart.restaurant.name,
    });
  }
  return id;
}

export async function loadOrderableCart(tx: Db, userId: string, profile: Profile) {
  const cart = await loadCart(tx, userId, profile);
  const { restaurant, etaMinutes } = cart;
  if (!restaurant || etaMinutes === null) {
    throw new HttpError(409, "empty_cart", "Your cart is empty");
  }
  for (const line of cart.lines) assertOrderable(line, profile);
  return { ...cart, restaurant, etaMinutes };
}

/** An order that is ready for a yes: its dishes, where it goes, and a hash of both. */
export type Basket = {
  cart: Parameters<typeof insertOrder>[1];
  address: string;
  hash: string;
};

async function loadOwnCart(tx: Db, userId: string): Promise<Basket> {
  const profile = await requireProfile(userId, tx);
  const cart = await loadOrderableCart(tx, userId, profile);
  return { cart, address: profile.address, hash: hashCart(cart, profile) };
}

/** Replaces any unused id, so only the newest one can be confirmed. */
export async function issueConfirmation(
  tx: Db,
  userId: string,
  cartHash: string,
  step: 1 | 2,
  { payment_method, voucher }: PayInput = {},
) {
  await tx
    .delete(confirmations)
    .where(and(eq(confirmations.userId, userId), isNull(confirmations.usedAt)));
  const id = newId("cnf");
  const expiresAt = new Date(Date.now() + CONFIRMATION_LIFETIME_MS);
  await tx
    .insert(confirmations)
    .values({ id, userId, cartHash, step, expiresAt, paymentMethod: payment_method, voucher });
  return { confirmation_id: id, expires_at: expiresAt.toISOString() };
}

/** Without a choice, a preview looks the same as it always did. */
export const isChosen = ({ payment_method, voucher }: PayInput) =>
  payment_method !== undefined || voucher !== undefined;

export async function previewOrder(
  userId: string,
  { max_total = Infinity, ...pay }: z.output<typeof previewOrderInput> = {},
) {
  return getDb().transaction(async (tx) => {
    await lockUser(tx, userId);
    const profile = await requireProfile(userId, tx);
    const cart = await loadOrderableCart(tx, userId, profile);

    if (cart.total > max_total) {
      throw new HttpError(
        409,
        "over_limit",
        `The cart is ₹${cart.total}, which is over the limit of ₹${max_total}`,
      );
    }

    const payment = await priceOrder(tx, userId, cart.total, choicesOf(pay));
    return {
      ...(await issueConfirmation(tx, userId, hashCart(cart, profile), 1, pay)),
      needs_second_confirmation: cart.total > SECOND_CONFIRMATION_ABOVE,
      address: profile.address,
      ...publicCart(cart, profile),
      ...(isChosen(pay) && { payment }),
    };
  });
}

type PlaceInput = z.output<typeof placeOrderInput> & Partial<z.output<typeof checkoutInput>>;

export const placeOrder = (userId: string, input: PlaceInput) =>
  placeConfirmed(userId, input, loadOwnCart, (tx) => clearCart(tx, userId));

/**
 * The only way from a yes to an order. `load` makes every check again, and an
 * id for one kind of basket never fits another, because the hashes differ.
 */
export async function placeConfirmed(
  userId: string,
  { confirmation_id, payment_method }: PlaceInput,
  load: (tx: Db, userId: string) => Promise<Basket>,
  afterwards: (tx: Db, orderId: string) => Promise<void>,
) {
  const result = await getDb().transaction(async (tx) => {
    // Two calls with the same id wait here, so the second one sees it used.
    await lockUser(tx, userId);
    const [confirmation] = await tx
      .select()
      .from(confirmations)
      .where(
        and(
          eq(confirmations.id, confirmation_id),
          eq(confirmations.userId, userId),
        ),
      );
    if (!confirmation) {
      throw new HttpError(
        409,
        "invalid_confirmation",
        "This confirmation id is not valid. Preview the order again",
      );
    }
    const now = new Date();
    if (confirmation.usedAt) {
      throw new HttpError(
        409,
        "confirmation_used",
        "This confirmation id already placed an order",
      );
    }
    if (confirmation.expiresAt <= now) {
      throw new HttpError(
        409,
        "confirmation_expired",
        "This confirmation id has expired. Preview the order again",
      );
    }

    // Check everything again: the profile or restaurant may have changed.
    const { cart, address, hash } = await load(tx, userId);
    if (hash !== confirmation.cartHash) {
      throw new HttpError(
        409,
        "cart_changed",
        "The cart or address changed after the preview. Preview the order again",
      );
    }

    const pay = {
      payment_method: payment_method ?? confirmation.paymentMethod ?? undefined,
      voucher: confirmation.voucher ?? undefined,
    };
    const payment = await priceOrder(tx, userId, cart.total, choicesOf(pay));

    // The full price counts, so a voucher cannot get around the second yes.
    if (cart.total > SECOND_CONFIRMATION_ABOVE && confirmation.step === 1) {
      return {
        askAgain: await issueConfirmation(
          tx,
          userId,
          confirmation.cartHash,
          2,
          pay,
        ),
        total: cart.total,
      };
    }

    const orderId = await insertOrder(tx, cart, {
      userId,
      confirmationId: confirmation.id,
      address,
      placedAt: now,
    }, payment);
    await tx
      .update(confirmations)
      .set({ usedAt: now })
      .where(eq(confirmations.id, confirmation.id));
    await afterwards(tx, orderId);
    return { order: await trackOrder(userId, orderId, tx) };
  });

  if (result.order) return result.order;
  // Thrown after the transaction, so the new id is saved and not rolled back.
  throw new HttpError(
    409,
    "second_confirmation_required",
    `Nothing was ordered yet. ₹${result.total} is above ₹${SECOND_CONFIRMATION_ABOVE}, so ask the user once more. If they agree again, place the order with the new confirmation_id`,
    result.askAgain,
  );
}

async function findOrders(db: Db, userId: string, orderId?: string) {
  const rows = await db
    .select({ order: orders, restaurantName: restaurants.name })
    .from(orders)
    .innerJoin(restaurants, eq(restaurants.id, orders.restaurantId))
    .where(
      and(
        eq(orders.userId, userId),
        orderId === undefined ? undefined : eq(orders.id, orderId),
      ),
    )
    .orderBy(desc(orders.placedAt))
    .limit(RECENT_ORDERS);
  const items = await db
    .select()
    .from(orderItems)
    .where(
      inArray(
        orderItems.orderId,
        rows.map(({ order }) => order.id),
      ),
    )
    .orderBy(asc(orderItems.dishId));

  const now = new Date();
  return rows.map(({ order, restaurantName }) => {
    const progress = orderProgress(order, now);
    return {
      order_id: order.id,
      status: progress.status,
      minutes_left: progress.minutesLeft,
      can_cancel: progress.canCancel,
      restaurant: { id: order.restaurantId, name: restaurantName },
      items: items
        .filter((item) => item.orderId === order.id)
        .map(({ dishId, name, price, quantity }) => ({
          dish_id: dishId,
          name,
          price,
          quantity,
        })),
      total: order.total,
      address: order.address,
      eta_minutes: order.etaMinutes,
      timeline: progress.timeline.map(({ status, at }) => ({
        status,
        at: at.toISOString(),
      })),
      // Most orders have neither, and then they look the same as before.
      ...((order.discount > 0 || order.paymentMethod === "wallet") && {
        payment: {
          method: order.paymentMethod,
          voucher: order.voucher,
          discount: order.discount,
          to_pay: order.total - order.discount,
        },
      }),
    };
  });
}

export const listOrders = (userId: string) => findOrders(getDb(), userId);

/** The dishes reported as missing or wrong, for all of a user's orders. */
export const listProblems = (userId: string) =>
  getDb()
    .select({
      order_id: orderProblems.orderId,
      dish_id: orderProblems.dishId,
      problem: orderProblems.problem,
      quantity: orderProblems.quantity,
      refund: orderProblems.refund,
    })
    .from(orderProblems)
    .innerJoin(orders, eq(orders.id, orderProblems.orderId))
    .where(eq(orders.userId, userId))
    .orderBy(asc(orderProblems.id));

/** The same list, with what only the web page shows. */
export async function listOrdersForPage(userId: string) {
  const [list, problems, extras] = await Promise.all([
    listOrders(userId),
    listProblems(userId),
    getDb()
      .select({ id: orders.id, payment: orders.paymentMethod, rating: orders.rating })
      .from(orders)
      .where(eq(orders.userId, userId)),
  ]);
  const byId = new Map(extras.map((extra) => [extra.id, extra]));
  return list.map((order) => {
    const extra = byId.get(order.order_id);
    return {
      ...order,
      payment_method: extra?.payment ?? DEFAULT_PAYMENT,
      your_rating: extra?.rating ?? null,
      can_report: canReport(order),
      problems: problems.filter(({ order_id }) => order_id === order.order_id),
    };
  });
}

export async function trackOrder(
  userId: string,
  orderId: string,
  db: Db = getDb(),
) {
  const [order] = await findOrders(db, userId, orderId);
  if (!order) throw new HttpError(404, "order_not_found", "No such order");
  return order;
}

export async function trackLatestOrder(userId: string) {
  const [latest] = await listOrders(userId);
  if (!latest) {
    throw new HttpError(404, "order_not_found", "You have no orders yet");
  }
  return latest;
}

export async function cancelOrder(userId: string, orderId: string) {
  return getDb().transaction(async (tx) => {
    await lockUser(tx, userId);
    const order = await trackOrder(userId, orderId, tx);
    if (order.status === "CANCELLED") return order;
    if (!order.can_cancel) {
      throw new HttpError(
        409,
        "too_late_to_cancel",
        "The kitchen has already started, so this order cannot be cancelled",
      );
    }
    await tx
      .update(orders)
      .set({ cancelledAt: new Date() })
      .where(eq(orders.id, orderId));
    await returnPayment(tx, userId, orderId);
    return trackOrder(userId, orderId, tx);
  });
}

export async function rateOrder(
  userId: string,
  orderId: string,
  { stars }: z.output<typeof rateOrderInput>,
) {
  const order = await trackOrder(userId, orderId);
  if (order.status !== "DELIVERED") {
    throw new HttpError(
      409,
      "not_delivered",
      "You can rate an order after it is delivered",
    );
  }
  await getDb().update(orders).set({ rating: stars }).where(eq(orders.id, orderId));
  return { order_id: orderId, your_rating: stars };
}
