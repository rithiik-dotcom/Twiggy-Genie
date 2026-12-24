import { and, desc, eq, isNotNull, isNull, sum } from "drizzle-orm";
import { z } from "zod";
import { getDb, type Db } from "@/db/client";
import { orders, walletEntries } from "@/db/schema";
import { discountOf, findOffer, OFFERS } from "@/domain/offers";
import {
  DEFAULT_PAYMENT,
  PAYMENT_METHODS,
  PAYMENT_NAMES,
  type Payment,
  type PaymentMethod,
} from "@/domain/payment";
import { TOP_UPS } from "@/domain/wallet";
import { lockUser } from "./carts";
import { HttpError } from "./http";

const MAX_BALANCE = 10_000;
const SHOWN_ENTRIES = 50;

/** How the user wants to pay. Both are left out unless they asked for them. */
export const payInput = z.object({
  payment_method: z
    .enum(PAYMENT_METHODS)
    .optional()
    .describe("Only if the user says how they want to pay. Cash on delivery otherwise. All are a demo"),
  voucher: z
    .string()
    .max(30)
    .optional()
    .describe("A voucher code, only if the user asks for one. view_wallet lists them"),
});
export type PayInput = z.output<typeof payInput>;

export const topUpInput = z.object({
  amount: z.number().refine((value) => TOP_UPS.some((one) => one === value), "Choose one of the amounts"),
});

type Entry = typeof walletEntries.$inferInsert;

/** Call with the user locked, so two changes cannot spend the same money. */
export const addWalletEntry = (tx: Db, entry: Entry) => tx.insert(walletEntries).values(entry);

/** The balance is never stored. It is always the sum of what happened. */
async function balanceOf(db: Db, userId: string) {
  const [row] = await db
    .select({ total: sum(walletEntries.amount) })
    .from(walletEntries)
    .where(eq(walletEntries.userId, userId));
  return Number(row.total ?? 0);
}

/** Vouchers on orders that were not cancelled. */
async function usedVouchers(db: Db, userId: string) {
  const rows = await db
    .select({ code: orders.voucher })
    .from(orders)
    .where(and(eq(orders.userId, userId), isNotNull(orders.voucher), isNull(orders.cancelledAt)));
  return new Set(rows.map(({ code }) => code));
}

/**
 * Works out what an order costs with this voucher and way to pay, or refuses.
 * Runs for the preview and again for the order. `total` stays the full price.
 */
export async function priceOrder(
  tx: Db,
  userId: string,
  total: number,
  { method, voucher }: { method: PaymentMethod; voucher: string | null },
): Promise<Payment> {
  let discount = 0;
  let code: string | null = null;
  if (voucher !== null) {
    const refuse = (message: string) => new HttpError(409, "voucher_not_valid", message);
    const offer = findOffer(voucher);
    if (!offer) throw refuse("There is no such voucher");
    code = offer.code;
    if (total < offer.minTotal) throw refuse(`${code} needs an order of at least ₹${offer.minTotal}`);
    if (offer.paymentMethod && offer.paymentMethod !== method) {
      throw refuse(`${code} only works when paying with ${PAYMENT_NAMES[offer.paymentMethod]}`);
    }
    if ((await usedVouchers(tx, userId)).has(code)) throw refuse(`You have already used ${code}`);
    discount = discountOf(offer, total);
  }
  const to_pay = total - discount;
  if (method === "wallet") {
    const balance = await balanceOf(tx, userId);
    if (balance < to_pay) {
      throw new HttpError(
        409,
        "wallet_too_low",
        `The Twiggy Wallet has ₹${balance}, and this order costs ₹${to_pay}. Add demo money on the Wallet page, or pay another way`,
      );
    }
  }
  return { method, voucher: code, discount, to_pay };
}

/** The user's choices, with nothing added that they did not ask for. */
export const choicesOf = ({ payment_method, voucher }: PayInput) => ({
  method: payment_method ?? DEFAULT_PAYMENT,
  voucher: voucher ?? null,
});

/** Money for a cancelled order comes back, unless it was never paid. */
export async function returnPayment(tx: Db, userId: string, orderId: string) {
  const [order] = await tx.select().from(orders).where(eq(orders.id, orderId));
  if (order.paymentMethod === "cash") return;
  await addWalletEntry(tx, {
    userId,
    orderId,
    kind: "cancelled",
    amount: order.total - order.discount,
    note: "Cancelled order",
  });
}

export async function viewWallet(userId: string) {
  const db = getDb();
  const [balance, used, entries] = await Promise.all([
    balanceOf(db, userId),
    usedVouchers(db, userId),
    db
      .select()
      .from(walletEntries)
      .where(eq(walletEntries.userId, userId))
      .orderBy(desc(walletEntries.id))
      .limit(SHOWN_ENTRIES),
  ]);
  return {
    balance,
    entries: entries.map(({ kind, amount, note, orderId, createdAt }) => ({
      kind,
      amount,
      note,
      order_id: orderId,
      at: createdAt.toISOString(),
    })),
    vouchers: OFFERS.map(({ code, title, minTotal, paymentMethod }) => ({
      code,
      title,
      min_total: minTotal,
      payment_method: paymentMethod ?? null,
      used: used.has(code),
    })),
  };
}
export type Wallet = Awaited<ReturnType<typeof viewWallet>>;

/** Demo money, so trying the wallet costs nothing. */
export async function topUp(userId: string, { amount }: z.output<typeof topUpInput>) {
  await getDb().transaction(async (tx) => {
    await lockUser(tx, userId);
    if ((await balanceOf(tx, userId)) + amount > MAX_BALANCE) {
      throw new HttpError(409, "wallet_full", `The wallet can hold at most ₹${MAX_BALANCE}`);
    }
    await addWalletEntry(tx, { userId, kind: "added", amount, note: "Demo money added" });
  });
  return viewWallet(userId);
}
