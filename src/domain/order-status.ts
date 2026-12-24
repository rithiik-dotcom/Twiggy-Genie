export type OrderStatus =
  | "PLACED"
  | "ACCEPTED"
  | "PREPARING"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "CANCELLED";

/** Still on its way, so its status will change. */
export const isActive = ({ status }: { status: OrderStatus }) =>
  status !== "DELIVERED" && status !== "CANCELLED";

export type OrderTimes = {
  placedAt: Date;
  cancelledAt: Date | null;
  prepMinutes: number;
  etaMinutes: number;
  speed: number;
};

/**
 * The order simulator. Status is worked out from the clock, so there is no
 * background job that can crash and leave an order stuck.
 */
export function orderProgress(order: OrderTimes, now: Date) {
  const at = (minutes: number) =>
    new Date(order.placedAt.getTime() + (minutes * 60_000) / order.speed);
  const steps: { status: OrderStatus; at: Date }[] = [
    { status: "PLACED", at: order.placedAt },
    { status: "ACCEPTED", at: at(order.prepMinutes * 0.1) },
    { status: "PREPARING", at: at(order.prepMinutes * 0.5) },
    { status: "OUT_FOR_DELIVERY", at: at(order.prepMinutes) },
    { status: "DELIVERED", at: at(order.etaMinutes) },
  ];

  const end = order.cancelledAt ?? now;
  // The first step always counts, even if two servers' clocks differ slightly.
  const timeline = steps.filter((step, i) => i === 0 || step.at <= end);
  if (order.cancelledAt) {
    timeline.push({ status: "CANCELLED", at: order.cancelledAt });
  }

  const status = timeline[timeline.length - 1].status;
  const elapsed =
    ((now.getTime() - order.placedAt.getTime()) / 60_000) * order.speed;
  return {
    status,
    timeline,
    /** Free to cancel until the kitchen starts cooking. */
    canCancel: status === "PLACED" || status === "ACCEPTED",
    minutesLeft:
      status === "CANCELLED"
        ? null
        : Math.min(
            order.etaMinutes,
            Math.max(0, Math.ceil(order.etaMinutes - elapsed)),
          ),
  };
}
