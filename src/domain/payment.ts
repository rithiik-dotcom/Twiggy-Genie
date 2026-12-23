/** Demo only: a choice of method, and never any payment details. */
export const PAYMENT_METHODS = ["upi", "card", "cash"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

/** For orders from Genie and other assistants, which do not ask. */
export const DEFAULT_PAYMENT: PaymentMethod = "cash";

export const PAYMENT_NAMES: Record<PaymentMethod, string> = {
  upi: "UPI",
  card: "Card",
  cash: "Cash on delivery",
};
