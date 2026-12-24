"use client";

import { RotateCcw } from "lucide-react";
import { useState } from "react";
import { call } from "./api";
import { Dialog } from "./dialog";
import { useShop, type Cart, type Order } from "./shop";

/** Fills the cart from an old order and opens the bill. Nothing is ordered yet. */
export function OrderAgain({
  order,
  onReady,
}: {
  order: Order;
  onReady: (leftOut: string[]) => void;
}) {
  const { cart, refresh } = useShop();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function fill() {
    setAsking(false);
    setBusy(true);
    const { data, error } = await call<{ cart: Cart; left_out: string[] }>(
      "POST",
      `/api/orders/${order.order_id}/reorder`,
    );
    await refresh();
    setBusy(false);
    if (data) onReady(data.left_out);
    else setProblem(error.message);
  }

  return (
    <>
      <button
        type="button"
        className="button-secondary shrink-0 max-sm:w-full"
        disabled={busy}
        onClick={() => (cart?.restaurant ? setAsking(true) : void fill())}
      >
        <RotateCcw className="size-4" aria-hidden="true" /> Order again
      </button>
      {asking && (
        <Dialog title="Replace your cart?" onClose={() => setAsking(false)}>
          <p className="text-muted">
            Your cart from {cart?.restaurant?.name} will be emptied first.
          </p>
          <div className="mt-6 grid gap-2 sm:grid-cols-2">
            <button type="button" className="button-secondary" onClick={() => setAsking(false)}>
              Keep my cart
            </button>
            <button type="button" className="button" onClick={() => void fill()}>
              Replace it
            </button>
          </div>
        </Dialog>
      )}
      {problem && (
        <Dialog title="Not available now" onClose={() => setProblem(null)}>
          <p className="text-muted">{problem}.</p>
          <button type="button" className="button mt-6 w-full" onClick={() => setProblem(null)}>
            OK
          </button>
        </Dialog>
      )}
    </>
  );
}
