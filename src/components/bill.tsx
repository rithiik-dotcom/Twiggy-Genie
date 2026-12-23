import { Clock, MapPin, TriangleAlert } from "lucide-react";
import type { Cart } from "./shop";

type BillProps = Pick<Cart, "items" | "total" | "eta_minutes" | "warnings"> & {
  address?: string;
};

/** What the user agrees to: dishes, total, time, address and any warning. */
export function Bill({ items, total, eta_minutes, warnings, address }: BillProps) {
  return (
    <div className="text-base">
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
      <p className="mt-3 flex justify-between border-t border-dashed border-ink/25 pt-3 text-lg font-bold">
        <span>To pay</span>
        <span className="tabular-nums">₹{total}</span>
      </p>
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
        <p key={warning} className="mt-3 flex gap-2 rounded-xl bg-turmeric-soft px-3 pt-2.5 pb-2">
          <TriangleAlert className="mt-1 size-4 shrink-0" aria-hidden="true" /> {warning}
        </p>
      ))}
    </div>
  );
}
