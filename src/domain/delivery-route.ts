import { seeded } from "./seeded";

export type Spot = { x: number; y: number };

/** Streets of the drawn map. The first and last lie outside the picture. */
export const STREETS = {
  x: [-40, 40, 110, 200, 270, 360, 440],
  y: [-40, 35, 90, 145, 220],
};

/** A made-up way along the streets, always the same for one restaurant. */
export function deliveryRoute(seed: string): Spot[] {
  const random = seeded(seed);
  const columns = STREETS.x.slice(1, -1);
  const rows = STREETS.y.slice(1, -1);
  const anyRow = () => rows[Math.floor(random() * rows.length)];
  let y = anyRow();
  const route = [{ x: columns[0], y }];
  for (const x of columns.slice(1)) {
    route.push({ x, y });
    const next = anyRow();
    // The last street ends at the door, so there is no turn after it.
    if (next !== y && x !== columns.at(-1)) route.push({ x, y: next });
    if (x !== columns.at(-1)) y = next;
  }
  return route;
}

/** The place after `share` (0 to 1) of the way. */
export function spotAlong(route: Spot[], share: number): Spot {
  const legs = route.slice(1).map((to, i) => {
    const from = route[i];
    return { from, to, length: Math.hypot(to.x - from.x, to.y - from.y) };
  });
  let left = share * legs.reduce((sum, { length }) => sum + length, 0);
  for (const { from, to, length } of legs) {
    if (left <= length) {
      const part = left / length;
      return { x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part };
    }
    left -= length;
  }
  return route[route.length - 1];
}

/** How much of the ride is done, 0 to 1. Null until the rider has left. */
export function rideShare(
  order: { eta_minutes: number; minutes_left: number | null; timeline: { status: string; at: string }[] },
  /** Simulated minutes per real minute. */
  speed: number,
  now: Date,
) {
  const at = (status: string) => {
    const step = order.timeline.find((entry) => entry.status === status);
    return step && ((Date.parse(step.at) - Date.parse(order.timeline[0].at)) / 60_000) * speed;
  };
  const leftAt = at("OUT_FOR_DELIVERY");
  if (leftAt === undefined || order.minutes_left === null) return null;
  const byThisClock =
    order.eta_minutes - ((now.getTime() - Date.parse(order.timeline[0].at)) / 60_000) * speed;
  // The server's count wins if the clock of this device is wrong.
  const remaining = Math.min(order.minutes_left, Math.max(order.minutes_left - 2, byThisClock));
  const ride = order.eta_minutes - leftAt;
  return Math.min(1, Math.max(0, 1 - remaining / ride));
}
