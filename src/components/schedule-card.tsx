import { Bike, CalendarClock, MapPin } from "lucide-react";
import type { ToolOutputs } from "./step-facts";

/** What the user says yes to: dishes, days, time window, address and highest price. */
export function SchedulePlan({
  when,
  items,
  total_today,
  max_total,
  address,
  restaurant,
  arrives,
}: Pick<
  ToolOutputs["preview_schedule"],
  "when" | "items" | "total_today" | "max_total" | "address" | "restaurant" | "arrives"
>) {
  return (
    <div className="space-y-2 text-base">
      <p className="flex items-start gap-2 text-lg leading-snug font-bold">
        <CalendarClock className="mt-0.5 size-5 shrink-0" aria-hidden="true" /> {when}
      </p>
      <p className="font-semibold">{restaurant.name}</p>
      <ul className="space-y-1">
        {items.map((item) => (
          <li key={item.dish_id} className="flex justify-between gap-4">
            <span>
              {item.quantity} × {item.name}
            </span>
            <span className="tabular-nums">₹{item.price * item.quantity}</span>
          </li>
        ))}
      </ul>
      <p className="flex justify-between border-t border-dashed border-ink/25 pt-2 font-bold">
        <span>Today&apos;s price</span>
        <span className="tabular-nums">₹{total_today}</span>
      </p>
      <p className="flex justify-between text-muted">
        <span>Never order above</span>
        <span className="tabular-nums">₹{max_total}</span>
      </p>
      <p className="flex items-start gap-2 text-muted">
        <Bike className="mt-1 size-4 shrink-0" aria-hidden="true" /> {arrives}
      </p>
      <p className="flex items-start gap-2 text-muted">
        <MapPin className="mt-1 size-4 shrink-0" aria-hidden="true" /> {address}
      </p>
    </div>
  );
}
