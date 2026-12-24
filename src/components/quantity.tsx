"use client";

import { Minus, Plus } from "lucide-react";
import { useState } from "react";
import { flyToCart } from "./motion/fly";
import { useShop } from "./shop";

/** "Add" until the dish is in the cart, then a stepper. */
export function Quantity({ dishId, name }: { dishId: string; name: string }) {
  const { cart, pending, add, setQuantity } = useShop();
  const quantity = cart?.items.find((item) => item.dish_id === dishId)?.quantity ?? 0;
  /** Only a tap here animates, not a cart that has just loaded. */
  const [tapped, setTapped] = useState(false);
  const change = (to: number, button: Element) => {
    setTapped(true);
    if (to > quantity) flyToCart(button);
    void (quantity === 0 ? add(dishId) : setQuantity(dishId, to));
  };
  const busy = pending.has(dishId);

  if (quantity === 0) {
    return (
      <button
        type="button"
        disabled={busy}
        onClick={(event) => change(1, event.currentTarget)}
        aria-label={`Add ${name} to cart`}
        className="inline-flex h-11 w-28 items-center justify-center gap-1 rounded-xl border border-action-text/50 bg-paper pt-0.5 font-bold text-action-text transition-colors hover:bg-action hover:text-white disabled:opacity-55"
      >
        Add <Plus className="-mt-0.5 size-4" aria-hidden="true" />
      </button>
    );
  }
  return (
    <div className={`inline-flex h-11 w-28 shrink-0 items-center rounded-xl bg-action font-bold text-white ${tapped ? "animate-pop" : ""}`}>
      <button
        type="button"
        disabled={busy}
        onClick={(event) => change(quantity - 1, event.currentTarget)}
        aria-label={quantity === 1 ? `Remove ${name}` : `One less ${name}`}
        className="grid h-full flex-1 place-items-center rounded-l-xl hover:bg-action-dark disabled:opacity-55"
      >
        <Minus className="size-4" />
      </button>
      <span className="min-w-6 pt-0.5 text-center" aria-live="polite">
        <span key={quantity} className={`block ${tapped ? "animate-pop" : ""}`}>{quantity}</span>
      </span>
      <button
        type="button"
        disabled={busy}
        onClick={(event) => change(quantity + 1, event.currentTarget)}
        aria-label={`One more ${name}`}
        className="grid h-full flex-1 place-items-center rounded-r-xl hover:bg-action-dark disabled:opacity-55"
      >
        <Plus className="size-4" />
      </button>
    </div>
  );
}
