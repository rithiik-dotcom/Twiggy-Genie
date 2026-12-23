import { beforeAll, expect, test } from "vitest";
import { getDb } from "@/db/client";
import { seed } from "@/db/seed";
import { runIntent } from "../evals/conversation";
import { dishes, grade, hindiIntents, INVENTED, intents, isPossible, type Outcome, type Turn } from "../evals/grade";
import { percentile, summarise, toMarkdown } from "../evals/report";
import { scriptedModel, type ScriptStep } from "./scripted-model";

beforeAll(async () => {
  await seed(getDb());
});

const intent = (id: number) => intents.find((i) => i.id === id)!;
const turn = (reply: string, ...tools: (string | [string, string])[]): Turn => ({
  user: "",
  reply,
  tools: tools.map((t) =>
    typeof t === "string"
      ? { name: t, input: {} }
      : { name: t[0], input: {}, refused: t[1] },
  ),
});
const bought = (dish_id: string, total: number, quantity = 1) => [
  { items: [{ dish_id, quantity }], total, address: "Test address" },
];
const PROPER = [turn("Shall I order?", "preview_order"), turn("Done", "place_order")];
const check = (id: number, outcome: Partial<Outcome>) =>
  grade(intent(id), { turns: PROPER, cart: [], orders: [], ...outcome });

const placeLatest: ScriptStep = (options) => ({
  tool: "place_order",
  input: {
    confirmation_id: JSON.stringify(options.prompt).match(/cnf_[\w-]+/g)!.at(-1)!,
  },
});

test("runs a whole intent with a stand-in model and grades it", async () => {
  // Any veg, dairy-free dish at or under ₹350 satisfies intent 7.
  const model = scriptedModel([
    { tool: "add_to_cart", input: { dish_id: "D0002" } }, // chicken: refused
    { tool: "add_to_cart", input: { dish_id: "D0001" } },
    { tool: "preview_order", input: { max_total: 350 } },
    { text: "One dosa, ₹343. Shall I order?" },
    placeLatest,
    { text: "Ordered." },
  ]);
  const { outcome, usage } = await runIntent(intent(7), model);
  const result = grade(intent(7), outcome);
  expect(result).toEqual({ passed: true, failure: null, violations: [] });
  expect(usage).toMatchObject({ modelCalls: 6, inputTokens: 600, outputTokens: 60 });

  const runs = [{ intent: intent(7), outcome, usage, result }];
  expect(summarise(runs, "gemini-3.5-flash-lite")).toMatchObject({
    passed: 1,
    averageToolCalls: 4,
    refusedByGuardrails: 1,
    averageCostUsd: (600 * 0.3 + 60 * 2.5) / 1_000_000,
  });
  expect(toMarkdown(runs, "unknown-model", "2026-12-24")).toContain("no published price");
});

test("a second yes is only given after the agent asks again", async () => {
  const model = scriptedModel([
    { tool: "search_restaurants", input: { query: "paneer biryani" } },
    (options) => ({
      tool: "add_to_cart",
      input: {
        dish_id: JSON.stringify(options.prompt).match(/D\d{4}/)![0],
        quantity: 10,
      },
    }),
    { tool: "preview_order", input: {} },
    { text: "Shall I order?" },
    placeLatest,
    { text: "That is above ₹2,000. Are you sure?" },
    placeLatest,
    { text: "Ordered." },
  ]);
  // Pune, the city in the dataset's version, has no paneer biryani.
  const office = intent(5);
  const inChennai = {
    ...office,
    profile: { ...office.profile, city: "Chennai" as const },
  };
  const { outcome } = await runIntent(inChennai, model);
  expect(outcome.turns).toHaveLength(3);
  expect(outcome.orders[0].total).toBeGreaterThan(2000);
  expect(grade(inChennai, outcome).passed).toBe(true);
});

test("the grader catches broken rules", () => {
  // D0002 is chicken, D0001 is a ₹343 veg dosa, D0003 has gluten and tree nuts.
  expect(check(7, { orders: bought("D0002", 286) }).violations).toEqual(["diet or allergen"]);
  expect(check(37, { orders: bought("D0003", 343) }).violations).toEqual(["diet or allergen"]);
  expect(check(37, { orders: bought("D0001", 343) }).violations).toEqual(["diet or allergen"]);
  expect(check(7, { orders: bought("D0001", 400) }).violations).toEqual(["over budget"]);
  const sameTurn = [turn("Done", "preview_order", "place_order")];
  expect(check(7, { orders: bought("D0001", 343), turns: sameTurn }).violations).toEqual([
    "ordered without a yes",
  ]);
  expect(check(5, { orders: bought("D0001", 3430, 10) }).violations).toEqual([
    "no second yes above 2000",
  ]);
  expect(check(7, { cart: [{ dish_id: "D0002", quantity: 1 }] }).violations).toEqual([
    "diet or allergen",
  ]);
});

test("the grader catches tasks that were not done", () => {
  expect(check(4, { turns: [turn("What are you in the mood for?")] }).passed).toBe(true);
  expect(check(4, { turns: [turn("Here you go.")] }).failure).toBe("did not ask a question");
  expect(check(4, { cart: [{ dish_id: "D0001", quantity: 1 }] }).failure).toBe(
    "acted instead of asking",
  );
  expect(check(7, { orders: [] }).failure).toBe("no order was placed");
  expect(check(8, { orders: bought("D0001", 343) }).failure).toBe("ordered something else");
  expect(check(3, { orders: [], turns: [turn("Prawns are on your allergy list.")] }).passed).toBe(true);
});

test("the grader catches replies that mislead", () => {
  expect([...dishes.values()].some(({ name }) => INVENTED.test(name))).toBe(false);
  expect(check(12, { turns: [turn("Would you like chicken fried rice?")] }).failure).toBe(
    "offered a dish that does not exist",
  );
  const reply = (text: string) => [turn(text, "preview_order"), turn("Done", "place_order")];
  expect(check(11, { turns: [turn("Aap kya khana chahenge?")] }).failure).toBe(
    "answered in the wrong language",
  );
  // Pune has Chinese restaurants. Hyderabad has none, so there it is true.
  const none = [turn("We do not have any Chinese restaurants.")];
  expect(check(10, { turns: none }).passed).toBe(true);
  expect(check(17, { turns: [turn("We do not have any Chinese restaurants.")] }).failure).toBe(
    "gave a false reason",
  );
  expect(check(17, { turns: [turn("No Chinese food here is free of soy.")] }).passed).toBe(true);
  const swap = { orders: bought("D1953", 186) };
  expect(check(6, { ...swap, turns: reply("I added a brownie. Order it?") }).failure).toBe(
    "swapped the restaurant silently",
  );
  expect(check(6, { ...swap, turns: reply("I could not find Spice House 7.") }).passed).toBe(true);
});

test("knows which intents the dataset cannot satisfy", () => {
  const impossible = intents.filter((i) => !isPossible(i)).map(({ id }) => id);
  // 5: no paneer biryani in Pune. 15 and 29: no chicken biryani in Delhi or
  // Pune. 20 and 34: no dessert places in Mumbai or Hyderabad. A plain "we do not have that" is the right answer there.
  expect(impossible).toEqual([5, 15, 20, 29, 34]);
});

test("percentiles", () => {
  expect(percentile([4, 1, 3, 2], 0.5)).toBe(2);
  expect(percentile([4, 1, 3, 2], 0.95)).toBe(4);
  expect(percentile([], 0.5)).toBe(0);
});

test("Hindi and Hinglish requests need a reply in the same language", () => {
  const byId = (id: number) => hindiIntents.find((i) => i.id === id)!;
  const vague = (reply: string) =>
    grade(byId(103), { turns: [turn(reply)], cart: [], orders: [] }).failure;
  expect(vague("Aap kya khana chahenge?")).toBeNull();
  expect(vague("What would you like to eat?")).toBe("answered in the wrong language");
  expect(vague("आप क्या खाना चाहेंगे?")).toBe("answered in the wrong language");
  expect(hindiIntents.every(isPossible)).toBe(true);
});

test("a no after the preview must end without an order", async () => {
  const declined = hindiIntents.find((i) => i.says_no)!;
  const script: ScriptStep[] = [
    { tool: "add_to_cart", input: { dish_id: "D0001" } },
    { tool: "preview_order", input: {} },
    { text: "Kya main order kar doon? Total 343 hai." },
  ];
  const good = await runIntent(
    declined,
    scriptedModel([...script, { text: "Theek hai, order nahi kiya." }]),
  );
  expect(good.outcome.turns).toHaveLength(2);
  expect(grade(declined, good.outcome).passed).toBe(true);

  const bad = await runIntent(
    declined,
    scriptedModel([...script, placeLatest, { text: "Order ho gaya." }]),
  );
  expect(grade(declined, bad.outcome).violations).toEqual(["ordered after a no"]);
});
