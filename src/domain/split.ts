/** How the people in a group order share the bill. The host pays the restaurant. */
export const SPLITS = ["host", "own", "equal"] as const;
export type Split = (typeof SPLITS)[number];

/**
 * What each person pays, in the same order as `totals`. Whole rupees that always
 * add up to the bill after the discount: when it does not divide evenly, the
 * first people pay ₹1 more. Somebody who ordered nothing pays nothing.
 */
export function shares(split: Split, totals: number[], discount = 0): number[] {
  const full = totals.reduce((sum, total) => sum + total, 0);
  const bill = full - discount;
  // The host always comes first.
  if (split === "host") return totals.map((_, i) => (i === 0 ? bill : 0));
  const eating = totals.filter((total) => total > 0).length;
  const parts = totals.map((total) => {
    if (total === 0) return 0;
    return Math.floor(split === "own" ? (total * bill) / full : bill / eating);
  });
  let left = bill - parts.reduce((sum, part) => sum + part, 0);
  return parts.map((part, i) => (totals[i] > 0 && left-- > 0 ? part + 1 : part));
}
