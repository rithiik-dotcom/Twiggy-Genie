import type { z } from "zod";
import { DIET_NAMES, type Diet } from "@/domain/food";
import { PAYMENT_NAMES, type Payment } from "@/domain/payment";
import type {
  cartOutput,
  historyOutput,
  menuOutput,
  orderOutput,
  previewOutput,
  problemOutput,
  scheduleOutput,
  schedulePreviewOutput,
  schedulesOutput,
  searchOutput,
  walletOutput,
} from "@/mcp/schemas";

export type ToolOutputs = {
  search_restaurants: z.infer<typeof searchOutput>;
  get_menu: z.infer<typeof menuOutput>;
  add_to_cart: z.infer<typeof cartOutput>;
  update_cart: z.infer<typeof cartOutput>;
  view_cart: z.infer<typeof cartOutput>;
  preview_order: z.infer<typeof previewOutput>;
  place_order: z.infer<typeof orderOutput>;
  track_order: z.infer<typeof orderOutput>;
  order_history: z.infer<typeof historyOutput>;
  report_problem: z.infer<typeof problemOutput>;
  view_wallet: z.infer<typeof walletOutput>;
  cancel_order: z.infer<typeof orderOutput>;
  preview_schedule: z.infer<typeof schedulePreviewOutput>;
  approve_schedule: z.infer<typeof scheduleOutput>;
  list_schedules: z.infer<typeof schedulesOutput>;
  change_schedule: z.infer<typeof schedulesOutput>;
};

/** One row of an opened step: what it is about, and one or more lines. */
export type Fact = [label: string, ...lines: string[]];
type Input = Record<string, unknown>;
type StepError = { code: string; message: string };

const SHOWN = 5;
const SPICE = ["not spicy", "very mild", "mild", "medium", "hot", "very hot"];
const ACTIONS: Record<string, string> = {
  pause: "Paused it",
  resume: "Started it again",
  skip_next: "Skipped the next order",
  cancel: "Cancelled it",
};

/** Some messages tell the model what to do next. People get these instead. */
const FOR_PEOPLE: Record<string, string> = {
  failed: "This step did not work, and nothing was changed",
  wait_for_user: "Genie has to wait for your answer first. Nothing was changed",
  second_confirmation_required:
    "Nothing is ordered yet. Orders above ₹2,000 need a second yes from you",
};

export const errorText = ({ code, message }: StepError) => FOR_PEOPLE[code] ?? message;

const words = (name: string) => name.replaceAll("_", " ");
const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const moment = new Intl.DateTimeFormat("en-IN", {
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Kolkata",
});
const at = (iso: string) => moment.format(new Date(iso));

/** The first few lines, and how many more there are. */
function some(lines: string[], total = lines.length) {
  const shown = lines.slice(0, SHOWN);
  return total > shown.length ? [...shown, `and ${total - shown.length} more`] : shown;
}

const dishLines = (items: { name: string; quantity: number; price: number }[]) =>
  items.map(({ name, quantity, price }) => `${quantity} × ${name}, ₹${price * quantity}`);

function searchedFor(input: Input) {
  const list = (value: unknown) =>
    (Array.isArray(value) ? value : [value]).map((name) => words(String(name))).join(", ");
  const spice = (value: unknown) => SPICE[Number(value)] ?? String(value);
  const wishes: Record<string, (value: unknown) => string> = {
    query: (value) => `“${value}”`,
    cuisine: (value) => `${value} food`,
    diet: (value) => (DIET_NAMES[value as Diet] ?? String(value)).toLowerCase(),
    exclude_allergens: (value) => `without ${list(value)}`,
    max_price: (value) => `up to ₹${value} a dish`,
    min_rating: (value) => `rated ${value} or more`,
    max_eta_minutes: (value) => `within ${value} minutes`,
    min_spice: (value) => `at least ${spice(value)}`,
    max_spice: (value) => `at most ${spice(value)}`,
  };
  return Object.entries(wishes)
    .filter(([name]) => input[name] !== undefined && input[name] !== "")
    .map(([name, say]) => say(input[name]))
    .join(", ");
}

function cartFacts({ restaurant, items, total, eta_minutes, warnings }: ToolOutputs["view_cart"]): Fact[] {
  if (!restaurant) return [["Cart", "Empty"]];
  return [
    ["Restaurant", restaurant.name],
    ["In the cart", ...dishLines(items)],
    ["Total", `₹${total}`],
    ...(eta_minutes === null ? [] : [["Arrives in", `about ${eta_minutes} minutes`] as Fact]),
    ...(warnings.length > 0 ? [["Please note", ...warnings] as Fact] : []),
  ];
}

function paymentFacts(payment?: Payment): Fact[] {
  if (!payment) return [];
  const { method, voucher, discount, to_pay } = payment;
  return [
    ...(voucher ? [["Voucher", `${voucher}, ₹${discount} off`] as Fact] : []),
    ["To pay", `₹${to_pay}, ${PAYMENT_NAMES[method]}, demo only`],
  ];
}

function orderFacts(order: ToolOutputs["track_order"]): Fact[] {
  return [
    ["Restaurant", order.restaurant.name],
    ["Dishes", ...dishLines(order.items)],
    ["Total", `₹${order.total}`],
    ...paymentFacts(order.payment),
    ["Status", sentence(words(order.status.toLowerCase()))],
    ...(order.minutes_left === null ? [] : [["Arrives in", `about ${order.minutes_left} minutes`] as Fact]),
    ["Address", order.address],
  ];
}

function planFacts(plan: Omit<ToolOutputs["preview_schedule"], "confirmation_id" | "expires_at" | "state">): Fact[] {
  return [
    ["When", plan.when],
    ["Restaurant", plan.restaurant.name],
    ["Dishes", ...dishLines(plan.items)],
    ["Today's price", `₹${plan.total_today}`],
    ["Never above", `₹${plan.max_total}`],
    ["Address", plan.address],
  ];
}

function schedulesFacts({ schedules }: ToolOutputs["list_schedules"]): Fact[] {
  if (schedules.length === 0) return [["Schedules", "None"]];
  return schedules.map(({ restaurant, status, when, next_order_at, recent_runs }) => [
    restaurant.name,
    `${when} (${status === "ended" ? "finished" : status})`,
    ...(next_order_at ? [`Next: ${at(next_order_at)}`] : []),
    ...(recent_runs.at(0)?.problem ? [`Last time nothing was ordered. ${recent_runs[0].problem}`] : []),
  ]);
}

const FACTS: { [Name in keyof ToolOutputs]: (result: ToolOutputs[Name], input: Input) => Fact[] } = {
  search_restaurants: (result) => {
    const { diet, allergens, city } = result.your_profile;
    const rules = [DIET_NAMES[diet], ...allergens.map((name) => `no ${words(name)}`), `in ${city}`];
    return [
      ["Your food rules", rules.join(", ")],
      ...(result.restaurants.length > 0
        ? [[
            "Found",
            ...some(
              result.restaurants.map(({ name, dishes }) =>
                dishes.length > 0 ? `${name}: ${dishes[0].name}, ₹${dishes[0].price}` : name,
              ),
              result.total_restaurants,
            ),
          ] as Fact]
        : [["Found", result.no_match_reason ?? "Nothing"] as Fact]),
      ...(result.closed_restaurants.length > 0
        ? [["Closed now", ...some(result.closed_restaurants.map(({ name }) => name))] as Fact]
        : []),
      ...(result.alternatives.length > 0
        ? [[
            "Instead",
            ...some(result.alternatives.map(({ name, price, restaurant }) => `${name}, ₹${price}, ${restaurant}`)),
          ] as Fact]
        : []),
    ];
  },
  get_menu: ({ restaurant, delivers_to_you, dishes }) => {
    const allowed = dishes.filter(({ not_for_you }) => not_for_you === null);
    return [
      ["Restaurant", `${restaurant.name}, ${restaurant.cuisine}, ${restaurant.is_open ? "open" : "closed"}`],
      ...(delivers_to_you ? [] : [["Delivery", "Not to your address"] as Fact]),
      ["Dishes for you", `${allowed.length} of ${dishes.length}`, ...some(allowed.map(({ name, price }) => `${name}, ₹${price}`))],
    ];
  },
  add_to_cart: cartFacts,
  update_cart: cartFacts,
  view_cart: cartFacts,
  preview_order: (preview, { max_total }) => [
    ...cartFacts(preview),
    ...paymentFacts(preview.payment),
    ["Address", preview.address],
    ...(max_total === undefined ? [] : [["Your limit", `₹${max_total}`] as Fact]),
    ["Next", preview.needs_second_confirmation ? "Waits for two yeses from you, because it is above ₹2,000" : "Waits for your yes"],
  ],
  place_order: orderFacts,
  track_order: orderFacts,
  cancel_order: orderFacts,
  order_history: ({ usual, orders }) => [
    ["Your usual", usual ? `${usual.name} from ${usual.restaurant}, ordered ${usual.times_ordered} times` : "None yet"],
    [
      "Past orders",
      ...(orders.length > 0
        ? some(orders.map(({ placed_at, restaurant, total }) => `${at(placed_at)}: ${restaurant.name}, ₹${total}`))
        : ["None yet"]),
    ],
  ],
  report_problem: ({ restaurant, items, refund }) => [
    ["Restaurant", restaurant.name],
    ["Reported", ...items.map(({ name, quantity, problem }) => `${quantity} × ${name}, ${problem}`)],
    ["Refund", `₹${refund} to your Twiggy Wallet, demo only`],
  ],
  view_wallet: ({ balance, entries, vouchers }) => {
    const refunds = entries.filter(({ kind }) => kind === "refund" || kind === "cancelled");
    const usable = vouchers.filter(({ used }) => !used);
    return [
      ["Balance", `₹${balance}, demo only`],
      ["Refunds", ...(refunds.length > 0 ? some(refunds.map(({ amount, note }) => `₹${amount}: ${note}`)) : ["None yet"])],
      ["Vouchers left", ...(usable.length > 0 ? usable.map(({ code, title }) => `${code}: ${title}`) : ["None"])],
    ];
  },
  preview_schedule: (plan) => [...planFacts(plan), ["Next", "Waits for your yes"]],
  approve_schedule: (plan) => [
    ...planFacts(plan),
    ...(plan.next_order_at ? [["Next order", at(plan.next_order_at)] as Fact] : []),
  ],
  list_schedules: schedulesFacts,
  change_schedule: (result, { action }) => [
    ["Change", ACTIONS[String(action)] ?? "Changed it"],
    ...schedulesFacts(result),
  ],
};

/** What a step did, in plain words. The ids and raw data stay out on purpose. */
export function stepFacts(name: string, input: unknown, result: object | null): Fact[] {
  const asked = (input ?? {}) as Input;
  const looked = name === "search_restaurants" ? searchedFor(asked) : "";
  const facts: Fact[] = looked ? [["Looked for", looked]] : [];
  if (!result) return [...facts, ["Now", "Still working on it"]];
  if ("error" in result) {
    return [...facts, ["What happened", errorText(result.error as StepError)]];
  }
  const explain = FACTS[name as keyof ToolOutputs] as
    | ((result: object, input: Input) => Fact[])
    | undefined;
  return [...facts, ...(explain?.(result, asked) ?? [["Result", "Done"] as Fact])];
}
