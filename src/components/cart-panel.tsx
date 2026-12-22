"use client";

import { useEffect, useState } from "react";
import type { viewCart } from "@/server/carts";
import type { trackOrder } from "@/server/orders";

type Cart = Awaited<ReturnType<typeof viewCart>>;
type Order = Awaited<ReturnType<typeof trackOrder>>;

const REFRESH_MS = 5000;

const STATUS_TEXT: Record<Order["status"], string> = {
  PLACED: "Order placed",
  ACCEPTED: "Restaurant accepted",
  PREPARING: "Being cooked",
  OUT_FOR_DELIVERY: "On the way",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
};

async function load<T>(url: string): Promise<T | null> {
  try {
    const response = await fetch(url);
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

/**
 * `version` changes whenever a tool finishes, which reloads the panel. It only
 * keeps reloading by itself while an order is on its way.
 */
export function CartPanel({ version }: { version: number }) {
  const [cart, setCart] = useState<Cart | null>(null);
  const [order, setOrder] = useState<Order | null>(null);

  const active =
    order !== null &&
    order.status !== "DELIVERED" &&
    order.status !== "CANCELLED";

  useEffect(() => {
    let current = true;
    async function refresh() {
      const [newCart, history] = await Promise.all([
        load<Cart>("/api/cart"),
        load<{ orders: Order[] }>("/api/orders"),
      ]);
      if (!current) return;
      if (newCart) setCart(newCart);
      if (history) setOrder(history.orders[0] ?? null);
    }
    void refresh();
    const timer = active ? setInterval(refresh, REFRESH_MS) : undefined;
    return () => {
      current = false;
      clearInterval(timer);
    };
  }, [version, active]);

  return (
    <aside className="max-h-[35dvh] space-y-4 overflow-y-auto md:max-h-none md:w-72 md:shrink-0">
      <section className="rounded-xl border border-stone-200 bg-white p-4">
        <h2 className="font-semibold">Your cart</h2>
        {cart?.restaurant ? (
          <>
            <p className="text-sm text-stone-600">{cart.restaurant.name}</p>
            <ul className="mt-3 space-y-2 text-sm">
              {cart.items.map((item) => (
                <li key={item.dish_id}>
                  <div className="flex justify-between gap-3">
                    <span>
                      {item.quantity} × {item.name}
                    </span>
                    <span>₹{item.line_total}</span>
                  </div>
                  {item.problem && <p className="text-red-700">{item.problem}</p>}
                </li>
              ))}
            </ul>
            <p className="mt-3 flex justify-between border-t border-stone-200 pt-3 font-semibold">
              <span>Total</span>
              <span>₹{cart.total}</span>
            </p>
            <p className="text-sm text-stone-600">
              About {cart.eta_minutes} minutes
            </p>
            {cart.warnings.map((warning) => (
              <p key={warning} className="mt-2 text-sm text-amber-800">
                {warning}
              </p>
            ))}
          </>
        ) : (
          <p className="mt-1 text-sm text-stone-600">
            {cart ? "Nothing here yet." : "Loading"}
          </p>
        )}
      </section>

      {order && (
        <section className="rounded-xl border border-stone-200 bg-white p-4">
          <h2 className="font-semibold">Latest order</h2>
          <p className="text-sm text-stone-600">{order.restaurant.name}</p>
          <p className="mt-2 font-medium text-green-800" role="status">
            {STATUS_TEXT[order.status]}
          </p>
          <p className="text-sm text-stone-600">
            {order.minutes_left ? `${order.minutes_left} minutes left, ` : ""}₹
            {order.total}
          </p>
        </section>
      )}
    </aside>
  );
}
