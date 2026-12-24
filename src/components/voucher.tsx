/** The title already says the way to pay, if there is one. */
export const voucherRules = ({ min_total }: { min_total: number }) => `Orders from ₹${min_total}`;

/** The torn-off part of a paper voucher, with its code. */
export function VoucherCode({ code }: { code: string }) {
  return (
    <span className="shrink-0 rounded-lg border-2 border-dashed border-ink/30 bg-brand-soft px-2.5 pt-1 pb-0.5 text-base font-bold text-ink tracking-wide">
      {code}
    </span>
  );
}
