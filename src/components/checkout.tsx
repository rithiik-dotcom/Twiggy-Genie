"use client";

import { Banknote, Check, CreditCard, Smartphone } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { previewOrder } from "@/server/orders";
import { DEFAULT_PAYMENT, PAYMENT_METHODS, PAYMENT_NAMES, type PaymentMethod } from "@/domain/payment";
import { call } from "./api";
import { Bill } from "./bill";
import { Dialog } from "./dialog";
import { useShop, type Order } from "./shop";

type Preview = Awaited<ReturnType<typeof previewOrder>>;
/** Long enough to see that it worked, before the page changes. */
const CELEBRATE_MS = 1800;

type Step =
  | { name: "checking" }
  | { name: "review"; preview: Preview; id: string }
  | { name: "second-yes"; preview: Preview; id: string }
  | { name: "placed"; restaurant: string }
  | { name: "stopped"; message: string };

/** The same preview, confirm and second confirm that the MCP tools use. */
export function useCheckout() {
  const router = useRouter();
  const { refresh } = useShop();
  const [step, setStep] = useState<Step | null>(null);
  const [payment, setPayment] = useState<PaymentMethod>(DEFAULT_PAYMENT);
  const [busy, setBusy] = useState(false);
  /** Closing the dialog or starting again makes older replies stale. */
  const attempt = useRef(0);

  // Runs from the tap and not from an effect, because every preview cancels
  // the confirmation id of the one before it.
  async function start() {
    const mine = ++attempt.current;
    setStep({ name: "checking" });
    const { data, error } = await call<Preview>("POST", "/api/orders/preview", {});
    if (mine !== attempt.current) return;
    setStep(
      data
        ? { name: "review", preview: data, id: data.confirmation_id }
        : { name: "stopped", message: error.message },
    );
  }

  async function place(preview: Preview, id: string) {
    const mine = attempt.current;
    setBusy(true);
    const { error } = await call<Order>("POST", "/api/orders", {
      confirmation_id: id,
      payment_method: payment,
    });
    await refresh();
    setBusy(false);
    if (mine !== attempt.current) return;
    if (!error) {
      setStep({ name: "placed", restaurant: preview.restaurant?.name ?? "The restaurant" });
    } else if (error.code === "second_confirmation_required" && error.confirmation_id) {
      setStep({ name: "second-yes", preview, id: error.confirmation_id });
    } else {
      setStep({ name: "stopped", message: error.message });
    }
  }

  const placed = step?.name === "placed";
  useEffect(() => {
    if (!placed) return;
    const timer = setTimeout(() => router.push("/orders"), CELEBRATE_MS);
    return () => clearTimeout(timer);
  }, [placed, router]);

  function close() {
    attempt.current += 1;
    setStep(null);
  }

  return { step, busy, payment, setPayment, start, place, close };
}

const PAYMENT_ICONS = { upi: Smartphone, card: CreditCard, cash: Banknote };

const BURST = Array.from({ length: 12 }, (_, i) => ["bg-turmeric", "bg-chilli", "bg-leaf"][i % 3]);

export function Checkout({
  step,
  busy,
  payment,
  setPayment,
  start,
  place,
  close,
}: ReturnType<typeof useCheckout>) {
  if (!step) return null;
  if (step.name === "checking") {
    return (
      <Dialog title="Check your order" onClose={close}>
        <div className="space-y-3" role="status" aria-label="Checking your order">
          <div className="skeleton h-6" />
          <div className="skeleton h-6 w-2/3" />
          <div className="skeleton h-11" />
        </div>
      </Dialog>
    );
  }
  if (step.name === "stopped") {
    return (
      <Dialog title="Not ordered yet" onClose={close}>
        <p role="alert" className="text-muted">{step.message}.</p>
        <button type="button" className="button mt-6 w-full" onClick={start}>
          Check the order again
        </button>
      </Dialog>
    );
  }
  if (step.name === "placed") {
    return (
      <Dialog title="Order placed" onClose={close}>
        <div className="flex flex-col items-center pt-6 pb-2 text-center">
          <div className="relative grid size-20 place-items-center">
            {BURST.map((colour, i) => (
              <span
                key={i}
                aria-hidden="true"
                className="absolute"
                style={{ transform: `rotate(${(i * 360) / BURST.length}deg) translateY(-1.5rem)` }}
              >
                <span className={`block h-3 w-1.5 animate-burst rounded-full ${colour}`} />
              </span>
            ))}
            <span className="relative grid size-20 animate-pop place-items-center rounded-full bg-leaf text-white">
              <Check className="size-10" strokeWidth={3} aria-hidden="true" />
            </span>
          </div>
          <p className="mt-6" role="status">{step.restaurant} has your order.</p>
          <Link href="/orders" className="button mt-5 w-full">
            Track your order
          </Link>
        </div>
      </Dialog>
    );
  }
  const { preview, id } = step;
  if (step.name === "second-yes") {
    return (
      <Dialog title={`Spend ₹${preview.total}?`} onClose={close}>
        <p className="text-muted">
          Nothing is ordered yet. Orders above ₹2,000 need a second yes, so a
          slip of the thumb cannot place one.
        </p>
        <div className="mt-6 grid gap-2 sm:grid-cols-2">
          <button type="button" className="button-secondary" onClick={close}>
            Go back
          </button>
          <button type="button" className="button" disabled={busy} onClick={() => place(preview, id)}>
            Yes, order it
          </button>
        </div>
      </Dialog>
    );
  }
  return (
    <Dialog title="Check your order" onClose={close}>
      <p className="mb-3 font-semibold">{preview.restaurant?.name}</p>
      <Bill {...preview} />
      <fieldset className="mt-5 border-t border-line pt-4">
        <legend className="sr-only">How would you like to pay?</legend>
        <p className="font-semibold" aria-hidden="true">How would you like to pay?</p>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {PAYMENT_METHODS.map((method) => {
            const Icon = PAYMENT_ICONS[method];
            return (
              <label key={method} className="choice relative flex-col justify-center gap-1 px-2 pt-3 text-center text-base leading-tight">
                <input
                  type="radio"
                  name="payment"
                  className="sr-only"
                  checked={payment === method}
                  onChange={() => setPayment(method)}
                />
                <Icon className="size-5" aria-hidden="true" />
                {PAYMENT_NAMES[method]}
              </label>
            );
          })}
        </div>
        <p className="mt-3 rounded-xl bg-turmeric-soft px-3 pt-2.5 pb-2 text-base">
          This is a demo. No real money is taken, and we never ask for card or UPI details.
        </p>
      </fieldset>
      <button type="button" className="button mt-6 w-full" disabled={busy} onClick={() => place(preview, id)}>
        {busy ? "Placing your order…" : `Place order, ₹${preview.total}`}
      </button>
    </Dialog>
  );
}
