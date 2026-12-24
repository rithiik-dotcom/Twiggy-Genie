/** Why the balance changed. Only "paid" takes money out. */
export const WALLET_KINDS = ["added", "paid", "refund", "cancelled"] as const;

/** Rupees of demo money that one tap adds. */
export const TOP_UPS = [500, 1000, 2000] as const;
