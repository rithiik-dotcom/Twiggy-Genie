/** How the people in a group order share the bill. The host pays the restaurant. */
export const SPLITS = ["host", "own", "equal"] as const;
export type Split = (typeof SPLITS)[number];

/**
 * What each person pays, in the same order as `totals`. Whole rupees that always
 * add up to the bill: when it does not divide evenly, the first people pay ₹1
 * more. Somebody who ordered nothing pays nothing.
 */
export function shares(split: Split, totals: number[]): number[] {
  const bill = totals.reduce((sum, total) => sum + total, 0);
  // The host always comes first.
  if (split === "host") return totals.map((_, i) => (i === 0 ? bill : 0));
  if (split === "own") return totals;
  const eating = totals.filter((total) => total > 0).length;
  let extra = eating > 0 ? bill % eating : 0;
  return totals.map((total) =>
    total === 0 ? 0 : Math.floor(bill / eating) + (extra-- > 0 ? 1 : 0),
  );
}
