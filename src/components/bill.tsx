import { Clock, MapPin, TriangleAlert } from "lucide-react";
import { PAYMENT_NAMES, type Payment } from "@/domain/payment";
import type { Cart } from "./shop";

type BillProps = Pick<Cart, "total" | "eta_minutes" | "warnings"> & {
  items: Omit<Cart["items"][number], "problem">[];
  address?: string;
  payment?: Payment;
};

/** What the user agrees to: dishes, total, time, address and any warning. */
export function Bill({ items, total, eta_minutes, warnings, address, payment }: BillProps) {
  return (
    <div className="receipt text-base">
      <ul className="space-y-1.5">
        {items.map((item) => (
          <li key={item.dish_id} className="flex justify-between gap-4">
            <span>
              {item.quantity} × {item.name}
            </span>
            <span className="tabular-nums">₹{item.line_total}</span>
          </li>
        ))}
      </ul>
      <dl className="mt-3 space-y-1 border-t border-line pt-3 text-muted">
        {[
          ["Food total", total],
          ["Delivery fee", 0],
          ["Taxes", 0],
        ].map(([name, rupees]) => (
          <div key={name} className="flex justify-between gap-4">
            <dt>{name}</dt>
            <dd className="tabular-nums">₹{rupees}</dd>
          </div>
        ))}
        {payment?.voucher && (
          <div key={payment.voucher} className="deal-in flex justify-between gap-4 font-semibold text-leaf">
            <dt>Voucher {payment.voucher}</dt>
            <dd className="tabular-nums">−₹{payment.discount}</dd>
          </div>
        )}
      </dl>
      <p className="mt-1 text-base text-muted">Delivery and taxes are ₹0 in this demo.</p>
      <p className="mt-3 flex justify-between border-t border-dashed border-ink/25 pt-3 text-lg font-bold">
        <span>To pay</span>
        <span className="tabular-nums">₹{payment?.to_pay ?? total}</span>
      </p>
      {payment && <p className="text-muted">{PAYMENT_NAMES[payment.method]}</p>}
      <div className="mt-2 space-y-1 text-muted">
        <p className="flex items-center gap-2">
          <Clock className="size-4 shrink-0" aria-hidden="true" /> About {eta_minutes} minutes
        </p>
        {address && (
          <p className="flex items-start gap-2">
            <MapPin className="mt-1 size-4 shrink-0" aria-hidden="true" /> {address}
          </p>
        )}
      </div>
      {warnings.map((warning) => (
        <p key={warning} className="mt-3 flex gap-2 rounded-xl bg-brand-soft px-3 pt-2.5 pb-2">
          <TriangleAlert className="mt-1 size-4 shrink-0" aria-hidden="true" /> {warning}
        </p>
      ))}
    </div>
  );
}
