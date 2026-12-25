"use client";

import { ChevronRight, ShoppingBag, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { isActive } from "@/domain/order-status";
import { DishArt } from "./art/dish-art";
import { Checkout, useCheckout } from "./checkout";
import { Dialog } from "./dialog";
import { Digits } from "./motion/text";
import { OrderProgress } from "./order-progress";
import { Quantity } from "./quantity";
import { useShop, type Cart } from "./shop";

function CartLines({ cart, onCheckout }: { cart: Cart; onCheckout: () => void }) {
  const blocked = cart.items.some((item) => item.problem);
  return (
    <>
      <ul className="divide-y divide-line">
        {cart.items.map((item) => (
          <li key={item.dish_id} data-dish className="from-right py-3">
            <div className="flex items-center gap-3">
              <div className="group shrink-0">
                <DishArt name={item.name} className="size-14 rounded-xl" />
              </div>
              <div className="min-w-0 flex-1 text-base leading-snug">
                <p className="font-semibold">{item.name}</p>
                <p className="text-muted tabular-nums">₹{item.line_total}</p>
              </div>
              <Quantity dishId={item.dish_id} name={item.name} />
            </div>
            {item.problem && <p className="mt-2 text-base text-chilli">{item.problem}</p>}
          </li>
        ))}
      </ul>
      {cart.warnings.map((warning) => (
        <p key={warning} className="mb-3 flex gap-2 rounded-xl bg-brand-soft px-3 pt-2.5 pb-2 text-base">
          <TriangleAlert className="mt-1 size-4 shrink-0" aria-hidden="true" /> {warning}
        </p>
      ))}
      <div className="flex items-end justify-between border-t border-line pt-3">
        <span className="text-base text-muted">Arrives in about {cart.eta_minutes} min</span>
        <span className="text-2xl leading-none font-bold tabular-nums">
          <Digits text={`₹${cart.total}`} />
        </span>
      </div>
      <button type="button" className="button mt-4 w-full" disabled={blocked} onClick={onCheckout}>
        {blocked ? "Remove the dish you cannot have" : "Check out"}
      </button>
    </>
  );
}

/** The cart and the order on its way: a side panel, or a bar on a phone. */
export function CartPanel() {
  const { cart, orders, failed, refresh } = useShop();
  const [open, setOpen] = useState(false);
  const checkout = useCheckout();

  const active = orders?.filter(isActive) ?? [];
  const count = cart?.items.reduce((sum, item) => sum + item.quantity, 0) ?? 0;
  const wide = count > 0 || active.length > 0 || failed;
  const startCheckout = () => {
    setOpen(false);
    void checkout.start();
  };

  return (
    <>
      <aside
        aria-label="Cart and orders"
        data-cart
        style={{ viewTransitionName: "cart-panel" }}
        className={`hidden shrink-0 overflow-x-hidden overflow-y-auto border-l border-line bg-surface transition-[width] duration-300 ease-out lg:block ${wide ? "w-[23rem]" : "w-28"}`}
      >
        {/* The content keeps its width, so nothing wraps while the panel opens. */}
        <div className={wide ? "w-[calc(23rem-1px)] p-4" : "px-2 py-6 text-center"}>
          <section className={wide ? "card p-4" : ""}>
            <h2 className={wide ? "flex items-center gap-2 text-xl" : "sr-only"}>
              Your cart
              {count > 0 && (
                <span key={count} className="grid h-7 min-w-7 animate-pop place-items-center rounded-full bg-action px-2 pt-0.5 text-base leading-none text-white">
                  {count}
                </span>
              )}
            </h2>
            {cart?.restaurant ? (
              <>
                <Link href={`/restaurants/${cart.restaurant.id}`} className="text-base text-muted underline-offset-2 hover:underline">
                  {cart.restaurant.name}
                </Link>
                <CartLines cart={cart} onCheckout={startCheckout} />
              </>
            ) : cart ? (
              <div className={wide ? "mt-1 flex items-center gap-2 text-base text-muted" : "text-base leading-snug text-muted"}>
                <ShoppingBag className={wide ? "size-5" : "mx-auto mb-2 size-7"} strokeWidth={1.5} aria-hidden="true" />
                Your cart is empty
              </div>
            ) : failed ? (
              <div className="py-4 text-base">
                <p>Your cart did not load.</p>
                <button type="button" className="button-quiet" onClick={() => void refresh()}>
                  Try again
                </button>
              </div>
            ) : (
              <div className="skeleton mx-auto size-12" role="status" aria-label="Loading your cart" />
            )}
          </section>

          {active.map((order) => (
            <Link key={order.order_id} href="/orders" className="card mt-4 block p-4 hover:border-ink/40">
              <OrderProgress order={order} />
              <p className="mt-3 flex items-center justify-between text-base text-muted">
                {order.restaurant.name}, ₹{order.payment?.to_pay ?? order.total}
                <ChevronRight className="size-5" aria-hidden="true" />
              </p>
            </Link>
          ))}
        </div>
      </aside>

      {(count > 0 || active.length > 0) && (
        <div data-cart className="shrink-0 animate-rise space-y-2 border-t border-line bg-paper px-4 py-2 lg:hidden">
          {/* One bar at a time, to leave room for the chat. */}
          {count === 0 && active.slice(0, 1).map((order) => (
            <Link key={order.order_id} href="/orders" className="flex min-h-11 items-center justify-between rounded-xl bg-leaf-soft px-4 pt-1 text-base font-semibold text-leaf">
              <span>{order.restaurant.name}</span>
              <span className="flex items-center gap-1">
                {order.minutes_left} min away <ChevronRight className="size-5" aria-hidden="true" />
              </span>
            </Link>
          ))}
          {cart && count > 0 && (
            <button key={count} type="button" className="button cart-bump w-full justify-between" onClick={() => setOpen(true)}>
              <span>
                {count} {count === 1 ? "item" : "items"}, ₹{cart.total}
              </span>
              <span className="flex items-center gap-1">
                View cart <ChevronRight className="size-5" aria-hidden="true" />
              </span>
            </button>
          )}
        </div>
      )}
      {open && cart && (
        <Dialog title={cart.restaurant?.name ?? "Your cart"} onClose={() => setOpen(false)}>
          {cart.restaurant ? (
            <CartLines cart={cart} onCheckout={startCheckout} />
          ) : (
            <p className="text-muted">Your cart is empty.</p>
          )}
        </Dialog>
      )}
      <Checkout {...checkout} />
    </>
  );
}
