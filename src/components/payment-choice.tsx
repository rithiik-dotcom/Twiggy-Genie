"use client";

import { Banknote, CreditCard, Smartphone, Wallet as WalletIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  DEFAULT_PAYMENT,
  PAYMENT_METHODS,
  PAYMENT_NAMES,
  type PaymentMethod,
} from "@/domain/payment";
import type { PayInput, Wallet } from "@/server/wallet";
import { call } from "./api";
import { nth } from "./motion/text";
import { VoucherCode, voucherRules } from "./voucher";

const PAYMENT_ICONS = { wallet: WalletIcon, upi: Smartphone, card: CreditCard, cash: Banknote };

export type PayChoice = PayInput & { payment_method: PaymentMethod };
export const FIRST_CHOICE: PayChoice = { payment_method: DEFAULT_PAYMENT };

/**
 * How to pay, and one voucher. Demo only, and never any payment details. The
 * server checks every change and works out the price.
 */
export function PaymentChoice({
  choice,
  total,
  busy,
  problem,
  onChange,
}: {
  choice: PayChoice;
  /** The price before any voucher. */
  total: number;
  busy: boolean;
  problem: string | null;
  onChange: (choice: PayChoice) => void;
}) {
  const [wallet, setWallet] = useState<Wallet | null>(null);
  useEffect(() => {
    void call<Wallet>("GET", "/api/wallet").then(({ data }) => data && setWallet(data));
  }, []);
  const vouchers = wallet?.vouchers.filter(({ used }) => !used) ?? [];

  function payWith(payment_method: PaymentMethod) {
    const bound = vouchers.find(({ code }) => code === choice.voucher)?.payment_method;
    const keep = !bound || bound === payment_method;
    onChange({ payment_method, voucher: keep ? choice.voucher : undefined });
  }

  return (
    <div className="mt-5 border-t border-line pt-4">
      <fieldset disabled={busy}>
        <legend className="sr-only">How would you like to pay?</legend>
        <p className="font-semibold" aria-hidden="true">How would you like to pay?</p>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {PAYMENT_METHODS.map((method, i) => {
            const Icon = PAYMENT_ICONS[method];
            const chosen = choice.payment_method === method;
            return (
              <label key={method} style={nth(i + 5)} className="choice deal-in relative flex-col justify-center gap-1 px-2 pt-3 text-center text-base leading-tight">
                <input
                  type="radio"
                  name="payment"
                  className="sr-only"
                  checked={chosen}
                  onChange={() => payWith(method)}
                />
                <Icon key={String(chosen)} className={`size-5 ${chosen ? "animate-pop" : ""}`} aria-hidden="true" />
                <span>
                  {PAYMENT_NAMES[method]}
                  {method === "wallet" && wallet && <span className="tabular-nums">, ₹{wallet.balance}</span>}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>
      {vouchers.length > 0 && (
        <fieldset className="mt-5" disabled={busy}>
          <legend className="font-semibold">Use a voucher</legend>
          <div className="mt-2 space-y-2">
            {vouchers.map((voucher) => {
              const { code, title, min_total, payment_method } = voucher;
              const short = min_total - total;
              return (
                <label key={code} className={`choice w-full gap-3 text-base leading-snug ${short > 0 ? "opacity-60" : ""}`}>
                  <input
                    type="checkbox"
                    className="size-4 shrink-0 accent-accent"
                    checked={choice.voucher === code}
                    disabled={short > 0}
                    onChange={({ target }) =>
                      onChange({
                        payment_method: (target.checked && payment_method) || choice.payment_method,
                        voucher: target.checked ? code : undefined,
                      })
                    }
                  />
                  <span className="min-w-0 flex-1 text-left">
                    <span className="block font-semibold">{title}</span>
                    <span className="block">{short > 0 ? `Add ₹${short} more to use it` : voucherRules(voucher)}</span>
                  </span>
                  <VoucherCode code={code} />
                </label>
              );
            })}
          </div>
        </fieldset>
      )}
      {problem && (
        <p role="alert" className="mt-3 text-base font-semibold text-chilli">
          {problem}.{" "}
          <Link href="/wallet" className="underline underline-offset-2">Open the wallet</Link>
        </p>
      )}
      <p className="mt-3 rounded-xl bg-brand-soft px-3 pt-2.5 pb-2 text-base">
        This is a demo. No real money is taken, and we never ask for card or UPI details.
      </p>
    </div>
  );
}
