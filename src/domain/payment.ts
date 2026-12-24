/** Demo only: a choice of method, and never any payment details. */
export const PAYMENT_METHODS = ["wallet", "upi", "card", "cash"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

/** For orders from Genie and other assistants, unless the user names another. */
export const DEFAULT_PAYMENT: PaymentMethod = "cash";

export const PAYMENT_NAMES: Record<PaymentMethod, string> = {
  wallet: "Twiggy Wallet",
  upi: "UPI",
  card: "Card",
  cash: "Cash on delivery",
};

/** How an order is paid. The limits of the app always look at the full total. */
export type Payment = {
  method: PaymentMethod;
  voucher: string | null;
  discount: number;
  to_pay: number;
};
