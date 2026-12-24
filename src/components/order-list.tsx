"use client";

import Link from "next/link";
import { withAsk } from "@/domain/ask";
import { isActive } from "@/domain/order-status";
import { PAYMENT_NAMES } from "@/domain/payment";
import { DishArt } from "./art/dish-art";
import { Genie } from "./art/genie";
import { Checkout, useCheckout } from "./checkout";
import { nth } from "./motion/text";
import { DeliveryMap } from "./delivery-map";
import { OrderAgain } from "./order-again";
import { CancelOrder, OrderProgress } from "./order-progress";
import { RateOrder } from "./rate-order";
import { useShop, type Order } from "./shop";

const when = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Kolkata",
});

const itemText = ({ items }: Order) =>
  items.map((item) => `${item.quantity} ${item.name}`).join(", ");

/** What was paid, and the voucher that made it less. */
const paidText = ({ total, payment }: Order) =>
  payment?.voucher
    ? `₹${payment.to_pay} (₹${payment.discount} off with ${payment.voucher})`
    : `₹${total}`;

/** What was missing or wrong, and the way to report it while that is possible. */
function OrderProblems({ order }: { order: Order }) {
  const refund = order.problems.reduce((sum, problem) => sum + problem.refund, 0);
  const all = order.items.reduce((sum, { quantity }) => sum + quantity, 0);
  const reported = order.problems.reduce((sum, { quantity }) => sum + quantity, 0);
  return (
    <>
      {refund > 0 && (
        <p className="mt-1 text-base font-semibold text-leaf">
          ₹{refund} refunded for{" "}
          {order.problems
            .map(({ dish_id, quantity }) => `${quantity} ${order.items.find((item) => item.dish_id === dish_id)?.name}`)
            .join(", ")}. It is in your{" "}
          <Link href="/wallet" className="underline underline-offset-2">Twiggy Wallet</Link> (demo, no real money)
        </p>
      )}
      {order.can_report && reported < all && (
        <Link
          href={withAsk("/chat", `Something was missing from my order from ${order.restaurant.name}: `)}
          className="button-quiet"
        >
          Something missing or wrong?
        </Link>
      )}
    </>
  );
}

export function OrderList({ speed, isGuest }: { speed: number; isGuest: boolean }) {
  const { orders, failed, refresh } = useShop();
  const checkout = useCheckout();

  if (!orders) {
    return failed ? (
      <div className="mt-8">
        <p>Your orders did not load.</p>
        <button type="button" className="button-secondary mt-3" onClick={() => void refresh()}>
          Try again
        </button>
      </div>
    ) : (
      <div className="mt-6 space-y-4" role="status" aria-label="Loading your orders">
        <Genie mood="cook" className="mx-auto w-28" />
        <div className="skeleton h-56" />
        <div className="skeleton h-24" />
      </div>
    );
  }
  if (orders.length === 0) {
    return (
      <div className="rise-in mt-8 flex flex-col items-center rounded-3xl bg-surface px-6 py-10 text-center">
        <Genie mood="wave" className="w-36" />
        <h2 className="mt-5 text-2xl">Your first order is one message away</h2>
        <Link href="/chat" className="button mt-5">
          Ask Genie
        </Link>
      </div>
    );
  }

  const active = orders.filter(isActive);
  const past = orders.filter((order) => !isActive(order));
  return (
    <>
      {active.map((order) => (
        <section key={order.order_id} className="card rise-in mt-6 p-5 shadow-card sm:p-7">
          <OrderProgress order={order} detailed />
          <DeliveryMap order={order} speed={speed} />
          <div className="mt-6 border-t border-line pt-4 leading-snug">
            <p className="font-bold">
              {order.restaurant.name}, {paidText(order)}
            </p>
            <p className="mt-1">{itemText(order)}</p>
            <p className="mt-1 text-base text-muted">To {order.address}</p>
            <p className="text-base text-muted">
              {PAYMENT_NAMES[order.payment_method]} (demo, no real money)
            </p>
            <div className="mt-2">
              <CancelOrder order={order} />
            </div>
          </div>
        </section>
      ))}
      {past.length > 0 && (
        <section className="mt-10">
          <h2 className="text-2xl">Earlier</h2>
          {isGuest && (
            <p className="mt-1 text-muted">The demo starts with three sample orders, so you can try everything here.</p>
          )}
          <ul className="mt-2 divide-y divide-line">
            {past.map((order, i) => (
              <li key={order.order_id} style={nth(Math.min(i, 8) + 2)} className="rise-in group flex flex-wrap items-center gap-4 py-4 sm:flex-nowrap">
                <DishArt name={order.items[0].name} className="size-18 shrink-0 rounded-2xl" />
                <div className="min-w-0 flex-1 leading-snug">
                  <p className="font-bold">{order.restaurant.name}</p>
                  <p className="text-base">{itemText(order)}</p>
                  <p className="text-base text-muted">
                    {order.status === "CANCELLED" ? "Cancelled" : "Delivered"}, ordered{" "}
                    {when.format(new Date(order.timeline[0].at))}, {paidText(order)}
                    {order.status === "CANCELLED" && order.payment_method !== "cash" && ". The money is in your Twiggy Wallet"}
                  </p>
                  <OrderProblems order={order} />
                  {order.status === "DELIVERED" && <RateOrder order={order} />}
                </div>
                <OrderAgain order={order} onReady={(leftOut) => void checkout.start(leftOut)} />
              </li>
            ))}
          </ul>
        </section>
      )}
      <Checkout {...checkout} />
    </>
  );
}
