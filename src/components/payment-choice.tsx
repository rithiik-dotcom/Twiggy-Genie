"use client";

import { Banknote, CreditCard, Smartphone } from "lucide-react";
import { PAYMENT_METHODS, PAYMENT_NAMES, type PaymentMethod } from "@/domain/payment";
import { nth } from "./motion/text";

const PAYMENT_ICONS = { upi: Smartphone, card: CreditCard, cash: Banknote };

/** Demo only: which method, and never any payment details. */
export function PaymentChoice({
  payment,
  setPayment,
}: {
  payment: PaymentMethod;
  setPayment: (method: PaymentMethod) => void;
}) {
  return (
    <fieldset className="mt-5 border-t border-line pt-4">
      <legend className="sr-only">How would you like to pay?</legend>
      <p className="font-semibold" aria-hidden="true">How would you like to pay?</p>
      <div className="mt-2 grid grid-cols-3 gap-2">
        {PAYMENT_METHODS.map((method, i) => {
          const Icon = PAYMENT_ICONS[method];
          return (
            <label key={method} style={nth(i + 5)} className="choice deal-in relative flex-col justify-center gap-1 px-2 pt-3 text-center text-base leading-tight">
              <input
                type="radio"
                name="payment"
                className="sr-only"
                checked={payment === method}
                onChange={() => setPayment(method)}
              />
              <Icon key={String(payment === method)} className={`size-5 ${payment === method ? "animate-pop" : ""}`} aria-hidden="true" />
              {PAYMENT_NAMES[method]}
            </label>
          );
        })}
      </div>
      <p className="mt-3 rounded-xl bg-brand-soft px-3 pt-2.5 pb-2 text-base">
        This is a demo. No real money is taken, and we never ask for card or UPI details.
      </p>
    </fieldset>
  );
}
