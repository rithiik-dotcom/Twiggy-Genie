"use client";

import { Star } from "lucide-react";
import { useState } from "react";
import { call } from "./api";
import { useShop, type Order } from "./shop";

const STARS = [1, 2, 3, 4, 5];

/** Stars for a delivered order. A second tap on another star changes it. */
export function RateOrder({ order }: { order: Order }) {
  const { refresh } = useShop();
  const [saving, setSaving] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const rating = saving ?? order.your_rating ?? 0;

  async function rate(stars: number) {
    setSaving(stars);
    const { error } = await call("PUT", `/api/orders/${order.order_id}/rating`, { stars });
    setProblem(error?.message ?? null);
    await refresh();
    setSaving(null);
  }

  return (
    <div className="-ml-2.5 flex flex-wrap items-center" role="group" aria-label={`Rate your order from ${order.restaurant.name}`}>
      {STARS.map((stars) => (
        <button
          key={stars}
          type="button"
          disabled={saving !== null}
          onClick={() => rate(stars)}
          aria-label={`${stars} ${stars === 1 ? "star" : "stars"}`}
          aria-pressed={stars === rating}
          className="grid h-11 w-10 place-items-center rounded-lg hover:bg-turmeric-soft"
        >
          <Star
            // A new key replays the animation when the star fills.
            key={stars <= rating ? "on" : "off"}
            className={`size-6 ${stars <= rating ? `fill-turmeric text-[#c98500] ${saving ? "animate-pop" : ""}` : "text-ink/45"}`}
            aria-hidden="true"
          />
        </button>
      ))}
      <span className="ml-1.5 pt-0.5 text-base text-muted" role="status">
        {problem ? `${problem}.` : rating > 0 ? "Your rating" : "How was it?"}
      </span>
    </div>
  );
}
