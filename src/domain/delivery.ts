import { distanceKm, type Point } from "./geo";

const RIDER_KM_PER_HOUR = 25;

/** Prep time of the slowest dish plus the ride, in whole minutes. */
export function etaMinutes(prepMinutes: number, from: Point, to: Point) {
  const travel = Math.ceil((distanceKm(from, to) / RIDER_KM_PER_HOUR) * 60);
  return prepMinutes + Math.max(travel, 1);
}
