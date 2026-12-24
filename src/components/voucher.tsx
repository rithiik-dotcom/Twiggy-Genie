import { PAYMENT_NAMES } from "@/domain/payment";
import type { Wallet } from "@/server/wallet";

type Voucher = Wallet["vouchers"][number];

/** What a voucher asks for, such as "Orders from ₹300, paid with UPI". */
export const voucherRules = ({ min_total, payment_method }: Voucher) =>
  `Orders from ₹${min_total}${payment_method ? `, paid with ${PAYMENT_NAMES[payment_method]}` : ""}`;

/** The torn-off part of a paper voucher, with its code. */
export function VoucherCode({ code }: { code: string }) {
  return (
    <span className="shrink-0 rounded-lg border-2 border-dashed border-ink/30 bg-brand-soft px-2.5 pt-1 pb-0.5 text-base font-bold tracking-wide">
      {code}
    </span>
  );
}
