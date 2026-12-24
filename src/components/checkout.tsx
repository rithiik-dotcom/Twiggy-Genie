"use client";

import { Bike, CalendarClock, Check } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { previewOrder } from "@/server/orders";
import { ADDRESS_NAMES, type AddressLabel } from "@/domain/addresses";
import { ADDRESS_ICONS, type SavedAddress } from "./addresses";
import { call } from "./api";
import { Bill } from "./bill";
import { Genie } from "./art/genie";
import { Dialog } from "./dialog";
import { nth } from "./motion/text";
import { FIRST_CHOICE, PaymentChoice, type PayChoice } from "./payment-choice";
import { ScheduleForm } from "./schedule-form";
import { useShop, type Order } from "./shop";

type Preview = Awaited<ReturnType<typeof previewOrder>>;
/** Long enough to see that it worked, before the page changes. */
const CELEBRATE_MS = 2500;

type Step =
  | { name: "checking" }
  | { name: "review"; preview: Preview; id: string; addresses: SavedAddress[] }
  | { name: "schedule"; total: number }
  | { name: "second-yes"; preview: Preview; id: string }
  | { name: "placed"; restaurant: string }
  | { name: "stopped"; message: string };

/** The same preview, confirm and second confirm that the MCP tools use. */
export function useCheckout() {
  const router = useRouter();
  const { refresh } = useShop();
  const [step, setStep] = useState<Step | null>(null);
  const [choice, setChoice] = useState<PayChoice>(FIRST_CHOICE);
  /** Why another way to pay or a voucher did not work. */
  const [payProblem, setPayProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** Dishes of an old order that could not come along. */
  const [leftOut, setLeftOut] = useState<string[]>([]);
  /** Closing the dialog or starting again makes older replies stale. */
  const attempt = useRef(0);

  // Runs from the tap and not from an effect, because every preview cancels
  // the confirmation id of the one before it.
  async function start(missing: string[] = []) {
    setLeftOut(missing);
    await check();
  }

  /** Every check starts without a voucher, so an old one cannot stop it. */
  async function check(pay = FIRST_CHOICE) {
    const mine = ++attempt.current;
    setChoice(pay);
    setPayProblem(null);
    setStep({ name: "checking" });
    const [{ data, error }, saved] = await Promise.all([
      call<Preview>("POST", "/api/orders/preview", pay),
      call<{ addresses: SavedAddress[] }>("GET", "/api/addresses"),
    ]);
    if (mine !== attempt.current) return;
    setStep(
      data
        ? { name: "review", preview: data, id: data.confirmation_id, addresses: saved.data?.addresses ?? [] }
        : { name: "stopped", message: error.message },
    );
  }

  /** The bill stays open and gets the new price. After a refusal the old one still counts. */
  async function pay(wanted: PayChoice) {
    const mine = attempt.current;
    setBusy(true);
    const { data, error } = await call<Preview>("POST", "/api/orders/preview", wanted);
    setBusy(false);
    if (mine !== attempt.current) return;
    setPayProblem(error?.message ?? null);
    if (!data) return;
    setChoice(wanted);
    setStep((now) => now?.name === "review" ? { ...now, preview: data, id: data.confirmation_id } : now);
  }

  /** The old preview was for the old address, so the order is checked again. */
  async function deliverTo(label: AddressLabel) {
    const mine = ++attempt.current;
    setStep({ name: "checking" });
    const { error } = await call("POST", `/api/addresses/${label}/use`);
    if (mine !== attempt.current) return;
    if (error) return setStep({ name: "stopped", message: error.message });
    router.refresh();
    await check(choice);
  }

  async function place(preview: Preview, id: string) {
    const mine = attempt.current;
    setBusy(true);
    const { error } = await call<Order>("POST", "/api/orders", {
      confirmation_id: id,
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

  function schedule(preview: Preview) {
    attempt.current += 1;
    setStep({ name: "schedule", total: preview.total });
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

  return { step, busy, leftOut, choice, payProblem, pay, start, check, deliverTo, place, schedule, close };
}

/** Thrown up in a fan. Fixed numbers, so it looks the same every time. */
const CONFETTI = Array.from({ length: 36 }, (_, i) => ({
  x: Math.round(Math.cos((i / 35) * Math.PI) * (5 + ((i * 7) % 6)) * 10) / 10,
  y: -(4 + ((i * 5) % 7)),
  colour: ["bg-accent", "bg-action", "bg-leaf", "bg-[#f7b3bd]"][i % 4],
}));

export function Checkout({
  step,
  busy,
  leftOut,
  choice,
  payProblem,
  pay,
  check,
  deliverTo,
  place,
  schedule,
  close,
}: ReturnType<typeof useCheckout>) {
  if (!step) return null;
  if (step.name === "checking") {
    return (
      <Dialog title="Check your order" onClose={close}>
        <div className="space-y-3" role="status" aria-label="Checking your order">
          <Genie mood="cook" className="mx-auto w-24" />
          <div className="skeleton h-6" />
          <div className="skeleton h-6 w-2/3" />
          <div className="skeleton h-11" />
        </div>
      </Dialog>
    );
  }
  if (step.name === "schedule") {
    return (
      <Dialog title="Order later" onClose={close}>
        <ScheduleForm total={step.total} onClose={close} />
      </Dialog>
    );
  }
  if (step.name === "stopped") {
    return (
      <Dialog title="Not ordered yet" onClose={close}>
        <p role="alert" className="text-muted">{step.message}.</p>
        <button type="button" className="button mt-6 w-full" onClick={() => void check()}>
          Check the order again
        </button>
      </Dialog>
    );
  }
  if (step.name === "placed") {
    return (
      <Dialog title="Order placed" onClose={close}>
        <div className="@container relative flex flex-col items-center pt-4 pb-2 text-center">
          <div className="relative">
            {CONFETTI.map(({ x, y, colour }, i) => (
              <span
                key={i}
                aria-hidden="true"
                className={`confetti absolute top-1/2 left-1/2 h-3 w-2 rounded-[2px] ${colour}`}
                style={{ ...nth(i), "--x": `${x}rem`, "--y": `${y}rem` } as CSSProperties}
              />
            ))}
            <Genie mood="happy" className="deal-in w-32" />
            <span className="absolute -right-3 bottom-1 grid size-12 animate-pop place-items-center rounded-full border-4 border-paper bg-leaf-fill text-white">
              <Check className="size-6" strokeWidth={3.5} aria-hidden="true" />
            </span>
          </div>
          <div className="relative mt-4 h-12 w-full overflow-hidden" aria-hidden="true">
            <span className="road absolute inset-x-0 bottom-0 h-1 rounded-full" />
            <span className="ride-off absolute bottom-1 left-0">
              <Bike className="rider-bob size-10 text-action-text" />
            </span>
          </div>
          <p className="mt-4" role="status">{step.restaurant} has your order.</p>
          <Link href="/orders" className="button mt-5 w-full">
            Track your order
          </Link>
        </div>
      </Dialog>
    );
  }
  const { preview, id } = step;
  const toPay = preview.payment?.to_pay ?? preview.total;
  if (step.name === "second-yes") {
    return (
      <Dialog title={`Spend ₹${toPay}?`} onClose={close}>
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
      {leftOut.length > 0 && (
        <p role="status" className="mb-3 rounded-xl bg-brand-soft px-3 pt-2.5 pb-2 text-base">
          Left out this time. {leftOut.join(". ")}.
        </p>
      )}
      <Bill {...preview} />
      {step.addresses.length > 0 && (
        <fieldset className="mt-5 border-t border-line pt-4">
          <legend className="sr-only">Where should it go?</legend>
          <p className="flex items-center justify-between font-semibold">
            <span aria-hidden="true">Where should it go?</span>
            <Link href="/profile#addresses" className="button-quiet">
              {step.addresses.length < 3 ? "Add another" : "Edit"}
            </Link>
          </p>
          <div className="mt-2 space-y-2">
            {step.addresses.map(({ label, address, city, in_use }) => {
              const Icon = ADDRESS_ICONS[label];
              const inUse = step.addresses.find((one) => one.in_use);
              const tooFar = inUse !== undefined && city !== inUse.city;
              return (
                <label key={label} className={`choice w-full text-base leading-snug ${tooFar ? "opacity-60" : ""}`}>
                  <input
                    type="radio"
                    name="address"
                    className="sr-only"
                    checked={in_use}
                    disabled={tooFar}
                    onChange={() => void deliverTo(label)}
                  />
                  <Icon className="size-5 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 flex-1 text-left">
                    <span className="font-semibold">{ADDRESS_NAMES[label]}</span>
                    <span className="block break-words">
                      {address}
                      {tooFar && `, ${city}. This restaurant does not deliver there`}
                    </span>
                  </span>
                  {in_use && <Check className="size-5 shrink-0" aria-hidden="true" />}
                </label>
              );
            })}
          </div>
        </fieldset>
      )}
      {preview.total <= 2000 && (
        <button type="button" className="button-secondary mt-4 w-full" onClick={() => schedule(preview)}>
          <CalendarClock className="size-4" aria-hidden="true" /> Order later or every day
        </button>
      )}
      <PaymentChoice choice={choice} total={preview.total} busy={busy} problem={payProblem} onChange={(wanted) => void pay(wanted)} />
      <button type="button" className={`button sticky bottom-4 mt-6 w-full shadow-card ${busy ? "shimmer" : ""}`} disabled={busy} onClick={() => place(preview, id)}>
        {busy ? "Placing your order…" : `Place order, ₹${toPay}`}
      </button>
    </Dialog>
  );
}
