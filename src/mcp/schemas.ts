import { z } from "zod";
import { DIETS, VEG_TYPES } from "@/domain/food";
import { PROBLEMS } from "@/domain/order-problems";
import { PAYMENT_METHODS } from "@/domain/payment";
import { WALLET_KINDS } from "@/domain/wallet";

const rupees = z.number().int().describe("Rupees");
const restaurantRef = z.object({ id: z.string(), name: z.string() });

const restaurant = z.object({
  id: z.string(),
  name: z.string(),
  city: z.string(),
  cuisine: z.string(),
  rating: z.number(),
  price_band: z.number().int(),
  open_hours: z.string(),
  is_open: z.boolean(),
});

const dish = z.object({
  id: z.string(),
  name: z.string(),
  veg_type: z.enum(VEG_TYPES),
  jain_friendly: z.boolean(),
  spice_level: z.number().int().describe("0 (none) to 5 (very hot)"),
  allergens: z.array(z.string()),
  price: rupees,
  rating: z.number(),
  eta_minutes: z.number().int(),
});

const payment = z
  .object({
    method: z.enum(PAYMENT_METHODS),
    voucher: z.string().nullable(),
    discount: rupees,
    to_pay: rupees.describe("The total minus the discount. Tell the user this amount"),
  })
  .optional()
  .describe("Only when a way to pay or a voucher was chosen. A demo, no real money moves");

export const walletOutput = z.object({
  balance: rupees.describe("Demo money the user can order with"),
  entries: z
    .array(
      z.object({
        kind: z.enum(WALLET_KINDS).describe("refund: a missing or wrong dish. cancelled: money back for a cancelled order"),
        amount: rupees.describe("Negative when the user paid"),
        note: z.string(),
        order_id: z.string().nullable(),
        at: z.string(),
      }),
    )
    .describe("Newest first"),
  vouchers: z.array(
    z.object({
      code: z.string(),
      title: z.string(),
      min_total: rupees.describe("The dishes have to cost at least this much"),
      payment_method: z.enum(PAYMENT_METHODS).nullable().describe("Works only when paying this way. Null means any way"),
      used: z.boolean(),
    }),
  ),
});

export const searchOutput = z.object({
  your_profile: z.object({
    city: z.string(),
    diet: z.enum(DIETS),
    allergens: z.array(z.string()),
    budget: rupees.nullable(),
  }),
  total_restaurants: z.number().int(),
  restaurants: z.array(
    restaurant.extend({
      matching_dishes: z.number().int(),
      dishes: z.array(dish).describe("The best matches, not the full menu"),
    }),
  ),
  closed_restaurants: z
    .array(restaurantRef)
    .describe("Closed places whose name matches the query"),
  no_match_reason: z
    .string()
    .nullable()
    .describe("Why nothing was found. Give the user this reason"),
  alternatives: z
    .array(
      z.object({
        dish_id: z.string(),
        name: z.string(),
        price: rupees,
        restaurant: z.string(),
        cuisine: z.string(),
        eta_minutes: z.number().int(),
      }),
    )
    .describe(
      "After an empty search: real dishes this user can eat. Offer one or two of these by name, and nothing else",
    ),
});

export const menuOutput = z.object({
  restaurant,
  delivers_to_you: z.boolean(),
  dishes: z.array(
    dish.extend({
      not_for_you: z
        .string()
        .nullable()
        .describe("Why this user cannot have the dish, or null"),
    }),
  ),
});

export const cartOutput = z.object({
  restaurant: restaurantRef.nullable(),
  items: z.array(
    z.object({
      dish_id: z.string(),
      name: z.string(),
      price: rupees,
      quantity: z.number().int(),
      line_total: rupees,
      problem: z
        .string()
        .nullable()
        .describe("Why this dish can no longer be ordered, or null"),
    }),
  ),
  total: rupees,
  eta_minutes: z.number().int().nullable(),
  budget: rupees.nullable().describe("The user's usual budget per order"),
  warnings: z.array(z.string()).describe("Tell the user each of these"),
});

export const previewOutput = cartOutput.extend({
  confirmation_id: z.string(),
  expires_at: z.string(),
  needs_second_confirmation: z.boolean(),
  address: z.string(),
  payment,
});

const status = z.enum([
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "CANCELLED",
]);

export const historyOutput = z.object({
  usual: z
    .object({
      dish_id: z.string(),
      name: z.string(),
      restaurant: z.string(),
      times_ordered: z.number().int(),
    })
    .nullable()
    .describe("The dish they order most and can have now. Null if there is none yet"),
  orders: z
    .array(
      z.object({
        order_id: z.string(),
        placed_at: z.string(),
        status,
        restaurant: restaurantRef,
        items: z.array(
          z.object({
            dish_id: z.string(),
            name: z.string(),
            price: rupees.describe("What it cost then"),
            quantity: z.number().int(),
            can_order_now: z
              .boolean()
              .describe("False if the restaurant is closed or the dish no longer fits their food rules"),
            refunded_quantity: z
              .number()
              .int()
              .describe("How many were already reported as missing or wrong"),
          }),
        ),
        total: rupees,
      }),
    )
    .describe("The last 20 orders, newest first"),
});

export const problemOutput = z.object({
  order_id: z.string(),
  restaurant: restaurantRef,
  items: z.array(
    z.object({
      dish_id: z.string(),
      name: z.string(),
      quantity: z.number().int(),
      problem: z.enum(PROBLEMS),
      refund: rupees,
    }),
  ),
  refund: rupees.describe("The total refund. Tell the user this exact amount"),
  note: z.string(),
});

const planItems = z.array(
  z.object({
    dish_id: z.string(),
    name: z.string(),
    price: rupees.describe("Today's price"),
    quantity: z.number().int(),
  }),
);

const plan = z.object({
  when: z.string().describe("The days, and when the order is placed in India time. The food arrives later"),
  repeats: z.boolean(),
  next_order_at: z.string().nullable(),
  restaurant: restaurantRef,
  items: planItems,
  total_today: rupees,
  arrives: z.string().describe("Tell the user this. The food does not arrive at the planned time"),
  max_total: rupees.describe("Above this, nothing is ordered that day"),
  address: z.string(),
});

export const schedulePreviewOutput = plan.extend({
  confirmation_id: z.string(),
  expires_at: z.string(),
  state: z.string(),
});

export const scheduleOutput = plan.extend({
  schedule_id: z.string(),
  status: z.enum(["draft", "active", "paused", "ended"]),
  recent_runs: z.array(
    z.object({
      planned_for: z.string(),
      order_id: z.string().nullable(),
      problem: z.string().nullable().describe("Why nothing was ordered"),
    }),
  ),
});

export const schedulesOutput = z.object({
  now: z.string().describe("The date and time in India"),
  schedules: z.array(scheduleOutput),
});

export const orderOutput = z.object({
  order_id: z.string(),
  status,
  minutes_left: z.number().int().nullable(),
  can_cancel: z.boolean(),
  restaurant: restaurantRef,
  items: z.array(
    z.object({
      dish_id: z.string(),
      name: z.string(),
      price: rupees,
      quantity: z.number().int(),
    }),
  ),
  total: rupees,
  address: z.string(),
  eta_minutes: z.number().int(),
  timeline: z.array(z.object({ status, at: z.string() })),
  payment,
});
