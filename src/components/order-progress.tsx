"use client";

import { Bike, Check, ChefHat, House, ReceiptText, ThumbsUp } from "lucide-react";
import { useState } from "react";
import { call } from "./api";
import { Genie, type Mood } from "./art/genie";
import { Digits, Words } from "./motion/text";
import { useShop, type Order } from "./shop";

const STEPS = [
  { status: "PLACED", label: "Order placed", Icon: ReceiptText },
  { status: "ACCEPTED", label: "Accepted", Icon: ThumbsUp },
  { status: "PREPARING", label: "Being cooked", Icon: ChefHat },
  { status: "OUT_FOR_DELIVERY", label: "On the way", Icon: Bike },
  { status: "DELIVERED", label: "Delivered", Icon: House },
] as const;

const HEADLINES: Record<Order["status"], string> = {
  PLACED: "Order sent to the restaurant",
  ACCEPTED: "Order accepted",
  PREPARING: "Your food is being cooked",
  OUT_FOR_DELIVERY: "Your food is on the way",
  DELIVERED: "Delivered. Enjoy your meal",
  CANCELLED: "This order was cancelled",
};

/** What the status means for the user, where the headline does not say it. */
const NOTES: Partial<Record<Order["status"], string>> = {
  PLACED: "Waiting for them to accept. You can still cancel.",
  ACCEPTED: "Cooking starts soon. You can still cancel.",
  PREPARING: "It is too late to cancel now.",
};

const MOODS: Record<Order["status"], Mood> = {
  PLACED: "wave",
  ACCEPTED: "happy",
  PREPARING: "cook",
  OUT_FOR_DELIVERY: "idle",
  DELIVERED: "happy",
  CANCELLED: "lost",
};

const clock = new Intl.DateTimeFormat("en-IN", {
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Kolkata",
});

/** Live status of one order. `detailed` also names each step and its time. */
export function OrderProgress({ order, detailed = false }: { order: Order; detailed?: boolean }) {
  const reached = STEPS.findLastIndex(({ status }) =>
    order.timeline.some((step) => step.status === status),
  );
  const cancelled = order.status === "CANCELLED";
  return (
    <div>
      <div className="flex items-end justify-between gap-4" role="status">
        <div className="flex min-w-0 items-center gap-3">
          <Genie mood={MOODS[order.status]} className={`shrink-0 ${detailed ? "w-16 sm:w-20" : "w-10"}`} />
          <p key={order.status} className={detailed ? "text-2xl leading-tight font-bold" : "leading-tight font-bold"}>
            <Words text={HEADLINES[order.status]} />
          </p>
        </div>
        {order.minutes_left ? (
          <p className="shrink-0 text-right leading-none">
            <span className={`font-bold tabular-nums ${detailed ? "text-4xl" : "text-2xl"}`}>
              <Digits text={`${order.minutes_left}`} />
            </span>{" "}
            <span className="text-base">min</span>
          </p>
        ) : null}
      </div>
      {detailed && NOTES[order.status] && <p className="mt-1 text-muted">{NOTES[order.status]}</p>}
      {!cancelled && (
        <ol className="mt-4 flex">
          {STEPS.map(({ status, label, Icon }, i) => {
            const done = i <= reached;
            const time = order.timeline.find((step) => step.status === status)?.at;
            return (
              <li key={status} className="relative flex-1 text-center text-sm">
                {i > 0 && (
                  <span
                    aria-hidden="true"
                    className={`absolute top-[calc(1rem-2px)] right-1/2 h-1 w-full ${i === reached && status !== "DELIVERED" ? "busy-bar" : done ? "bg-leaf" : "bg-line"}`}
                  />
                )}
                <span
                  // A new key replays the animation when the order moves on.
                  key={i === reached ? "now" : "then"}
                  className={`relative z-10 mx-auto grid size-8 place-items-center rounded-full ${done ? "bg-leaf-fill text-white" : "bg-line text-muted"} ${i === reached && status !== "DELIVERED" ? "animate-pop ring-4 ring-leaf/20" : ""}`}
                >
                  {i === reached && status !== "DELIVERED" && (
                    <span className="ping absolute inset-0 rounded-full bg-leaf-fill" aria-hidden="true" />
                  )}
                  {i < reached ? <Check className="size-4" /> : <Icon className="relative size-4" />}
                </span>
                <span className={detailed ? `mt-2 block leading-tight ${done ? "font-semibold" : "text-muted"}` : "sr-only"}>
                  {label}
                  {!done && <span className="sr-only">, not yet</span>}
                </span>
                {detailed && time && (
                  <span className="hidden text-muted sm:block">{clock.format(new Date(time))}</span>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

export function CancelOrder({ order }: { order: Order }) {
  const { refresh } = useShop();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function cancel() {
    setBusy(true);
    const { error } = await call("POST", `/api/orders/${order.order_id}/cancel`);
    setProblem(error?.message ?? null);
    setAsking(false);
    await refresh();
    setBusy(false);
  }

  if (problem) return <p role="alert" className="text-base text-chilli">{problem}.</p>;
  if (!order.can_cancel) return null;
  if (!asking) {
    return (
      <button type="button" className="button-quiet" onClick={() => setAsking(true)}>
        Cancel order
      </button>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="font-semibold">Cancel this order?</span>
      <button type="button" className="button" disabled={busy} onClick={cancel}>
        Yes, cancel it
      </button>
      <button type="button" className="button-secondary" onClick={() => setAsking(false)}>
        Keep it
      </button>
    </div>
  );
}
