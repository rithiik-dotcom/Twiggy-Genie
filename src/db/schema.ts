import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  doublePrecision,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { ADDRESS_LABELS } from "../domain/addresses";
import { DIETS, VEG_TYPES } from "../domain/food";
import { PROBLEMS } from "../domain/order-problems";
import { DEFAULT_PAYMENT, PAYMENT_METHODS } from "../domain/payment";

export const dietEnum = pgEnum("diet", DIETS);
export const vegTypeEnum = pgEnum("veg_type", VEG_TYPES);
export const tokenKindEnum = pgEnum("token_kind", ["session", "mcp"]);

const createdAt = () =>
  timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    email: text("email").unique(),
    passwordHash: text("password_hash"),
    /** From /api/eval/token or the demo button: no email or password to log in with. */
    isTest: boolean("is_test").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [
    check(
      "users_have_credentials",
      sql`${t.isTest} or (${t.email} is not null and ${t.passwordHash} is not null)`,
    ),
  ],
);

/** No row means the user has not told us their diet yet. We never assume one. */
export const profiles = pgTable("profiles", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  diet: dietEnum("diet").notNull(),
  allergens: text("allergens").array().notNull(),
  /** Default budget per order, in rupees. */
  budget: integer("budget"),
  address: text("address").notNull(),
  city: text("city").notNull(),
  lat: doublePrecision("lat").notNull(),
  lng: doublePrecision("lng").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/** The places a user picks from. The profile holds a copy of the one in use. */
export const savedAddresses = pgTable(
  "saved_addresses",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    label: text("label", { enum: ADDRESS_LABELS }).notNull(),
    address: text("address").notNull(),
    city: text("city").notNull(),
    lat: doublePrecision("lat").notNull(),
    lng: doublePrecision("lng").notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.label] })],
);

/** Browser sessions and MCP bearer tokens. Only a hash is stored. */
export const authTokens = pgTable(
  "auth_tokens",
  {
    tokenHash: text("token_hash").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: tokenKindEnum("kind").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("auth_tokens_user_idx").on(t.userId)],
);

export const loginFailures = pgTable(
  "login_failures",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    email: text("email").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("login_failures_email_idx").on(t.email, t.createdAt)],
);

/**
 * Counts uses for every limit in `src/server/limits.ts`, kept for a day. It
 * started with guests only, and test versions share the live database, so it
 * keeps its first name.
 */
export const guestUsage = pgTable(
  "guest_usage",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    /** What is counted, such as one person's Genie messages. Never a plain IP. */
    counter: text("counter").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("guest_usage_counter_idx").on(t.counter, t.createdAt)],
);

export const restaurants = pgTable(
  "restaurants",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    city: text("city").notNull(),
    cuisine: text("cuisine").notNull(),
    /** Untrusted text: some rows contain prompt injections. */
    description: text("description").notNull(),
    lat: doublePrecision("lat").notNull(),
    lng: doublePrecision("lng").notNull(),
    rating: doublePrecision("rating").notNull(),
    openHours: text("open_hours").notNull(),
    isOpen: boolean("is_open").notNull(),
    priceBand: integer("price_band").notNull(),
  },
  (t) => [index("restaurants_city_cuisine_idx").on(t.city, t.cuisine)],
);

export const dishes = pgTable(
  "dishes",
  {
    id: text("id").primaryKey(),
    restaurantId: text("restaurant_id")
      .notNull()
      .references(() => restaurants.id),
    name: text("name").notNull(),
    vegType: vegTypeEnum("veg_type").notNull(),
    jainFriendly: boolean("jain_friendly").notNull(),
    spiceLevel: integer("spice_level").notNull(),
    allergens: text("allergens").array().notNull(),
    /** Whole rupees. */
    price: integer("price").notNull(),
    prepMinutes: integer("prep_minutes").notNull(),
    rating: doublePrecision("rating").notNull(),
  },
  (t) => [
    index("dishes_restaurant_idx").on(t.restaurantId),
    check("dishes_price_positive", sql`${t.price} > 0`),
    check("dishes_spice_range", sql`${t.spiceLevel} between 0 and 5`),
  ],
);

/** A user has one cart, and all its dishes come from one restaurant. */
export const cartItems = pgTable(
  "cart_items",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    dishId: text("dish_id")
      .notNull()
      .references(() => dishes.id),
    quantity: integer("quantity").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.dishId] }),
    check("cart_items_quantity_positive", sql`${t.quantity} > 0`),
  ],
);

/** Proof that a user was shown one exact cart. Works once, then never again. */
export const confirmations = pgTable(
  "confirmations",
  {
    id: text("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    cartHash: text("cart_hash").notNull(),
    /** 2 when a large order has been shown to the user a second time. */
    step: integer("step").notNull().default(1),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("confirmations_user_idx").on(t.userId)],
);

/** Status is not stored: it is worked out from these times when asked. */
export const orders = pgTable(
  "orders",
  {
    id: text("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    restaurantId: text("restaurant_id")
      .notNull()
      .references(() => restaurants.id),
    /** Unique, so one confirmation can never create two orders. */
    confirmationId: text("confirmation_id")
      .notNull()
      .unique()
      .references(() => confirmations.id),
    address: text("address").notNull(),
    total: integer("total").notNull(),
    prepMinutes: integer("prep_minutes").notNull(),
    etaMinutes: integer("eta_minutes").notNull(),
    /** Simulated minutes that pass in one real minute. */
    speed: doublePrecision("speed").notNull(),
    placedAt: timestamp("placed_at", { withTimezone: true }).notNull(),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    /** What the user picked in the demo checkout. No money moves. */
    paymentMethod: text("payment_method", { enum: PAYMENT_METHODS })
      .notNull()
      .default(DEFAULT_PAYMENT),
    /** The user's own stars. Restaurant ratings come from the dataset only. */
    rating: integer("rating"),
  },
  (t) => [index("orders_user_idx").on(t.userId, t.placedAt)],
);

/** Name and price are copied, so later menu changes do not alter old orders. */
export const orderItems = pgTable(
  "order_items",
  {
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    dishId: text("dish_id")
      .notNull()
      .references(() => dishes.id),
    name: text("name").notNull(),
    price: integer("price").notNull(),
    quantity: integer("quantity").notNull(),
  },
  (t) => [primaryKey({ columns: [t.orderId, t.dishId] })],
);

/** Missing or wrong dishes, each with its demo refund. */
export const orderProblems = pgTable(
  "order_problems",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    dishId: text("dish_id")
      .notNull()
      .references(() => dishes.id),
    problem: text("problem", { enum: PROBLEMS }).notNull(),
    quantity: integer("quantity").notNull(),
    /** Rupees, worked out from what the dish cost in that order. */
    refund: integer("refund").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("order_problems_order_idx").on(t.orderId)],
);
