import type { PaymentMethod } from "./payment";

type Offer = {
  code: string;
  title: string;
  /** Rupees off, or a percentage with the most it can take off. */
  off: { rupees: number } | { percent: number; upTo: number };
  /** The food has to cost at least this much. */
  minTotal: number;
  /** Set for a payment offer: only when paying this way. */
  paymentMethod?: PaymentMethod;
};

/** Each one works once for each person, and an order can have one of them. */
export const OFFERS: Offer[] = [
  { code: "WELCOME50", title: "₹50 off", off: { rupees: 50 }, minTotal: 200 },
  { code: "WALLET10", title: "10% off, up to ₹75, with Twiggy Wallet", off: { percent: 10, upTo: 75 }, minTotal: 200, paymentMethod: "wallet" },
  { code: "UPI30", title: "₹30 off with UPI", off: { rupees: 30 }, minTotal: 300, paymentMethod: "upi" },
  { code: "TWIGGY10", title: "10% off, up to ₹100", off: { percent: 10, upTo: 100 }, minTotal: 400 },
  { code: "FEAST200", title: "₹200 off a big order", off: { rupees: 200 }, minTotal: 1500 },
];

export const findOffer = (code: string) =>
  OFFERS.find((offer) => offer.code === code.trim().toUpperCase());

export const discountOf = ({ off }: Offer, total: number) =>
  "rupees" in off ? off.rupees : Math.min(off.upTo, Math.floor((total * off.percent) / 100));
