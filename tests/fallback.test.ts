import type { LanguageModelV4StreamPart } from "@ai-sdk/provider";
import { APICallError, simulateReadableStream, type ModelMessage } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { POST as chat } from "@/app/api/chat/route";
import { getDb } from "@/db/client";
import { seed } from "@/db/seed";
import { createGenie } from "@/genie/agent";
import { AllModelsFailed, fallbackModel, forgetFailures } from "@/genie/fallback";
import { describeModelError, GENIE_IS_DOWN } from "@/genie/model-errors";
import { availableModels } from "@/genie/models";
import { viewCart } from "@/server/carts";
import { listOrders } from "@/server/orders";
import { newUser, request } from "./helpers";
import { scriptedModel, type ScriptStep } from "./scripted-model";

beforeAll(async () => {
  await seed(getDb());
});
beforeEach(() => {
  forgetFailures();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const usedUp = () => {
  throw new APICallError({
    message: "Generate content requests per day limit exceeded",
    url: "",
    requestBodyValues: {},
    statusCode: 429,
  });
};
const placeLatest: ScriptStep = (options) => ({
  tool: "place_order",
  input: {
    confirmation_id: JSON.stringify(options.prompt).match(/cnf_[\w-]+/g)!.at(-1)!,
  },
});
const ask = (content: string): ModelMessage[] => [{ role: "user", content }];

test("a switch in the middle of an answer repeats no tool call", async () => {
  const user = await newUser();
  const first = scriptedModel([{ tool: "add_to_cart", input: { dish_id: "D0001" } }, usedUp], "a");
  const second = scriptedModel(
    [{ tool: "preview_order", input: {} }, { text: "₹343. Shall I order?" }],
    "b",
  );
  const genie = await createGenie(user.id, [first, second]);
  const result = await genie.generate({ messages: ask("a dosa please") });
  expect(result.text).toBe("₹343. Shall I order?");
  expect((await viewCart(user.id)).items[0].quantity).toBe(1);
  // The backup sees what the first model already did.
  expect(JSON.stringify(second.doGenerateCalls[0].prompt)).toContain("add_to_cart");
});

test("a model that fails right after placing an order does not cause a second one", async () => {
  const user = await newUser();
  const preview = scriptedModel(
    [
      { tool: "add_to_cart", input: { dish_id: "D0001" } },
      { tool: "preview_order", input: {} },
      { text: "Shall I order?" },
    ],
    "a",
  );
  const messages = ask("a dosa please");
  const shown = await (await createGenie(user.id, [preview])).generate({ messages });
  messages.push(...shown.responseMessages, ...ask("yes"));

  const first = scriptedModel([placeLatest, usedUp], "b");
  // Even a careless backup that places the order again gets a refusal.
  const second = scriptedModel([placeLatest, { text: "Ordered." }], "c");
  const genie = await createGenie(user.id, [first, second]);
  const result = await genie.generate({ messages });
  expect(result.text).toBe("Ordered.");
  expect(JSON.stringify(result.responseMessages)).toContain("confirmation_used");
  expect(await listOrders(user.id)).toHaveLength(1);
});

test("a backup still cannot answer a preview by itself", async () => {
  const user = await newUser();
  const first = scriptedModel(
    [{ tool: "add_to_cart", input: { dish_id: "D0001" } }, { tool: "preview_order", input: {} }, usedUp],
    "a",
  );
  const second = scriptedModel([placeLatest, { text: "Shall I order?" }], "b");
  const genie = await createGenie(user.id, [first, second]);
  const result = await genie.generate({ messages: ask("kuch teekha chahiye") });
  expect(JSON.stringify(result.responseMessages)).toContain("wait_for_user");
  expect(await listOrders(user.id)).toHaveLength(0);
  expect(JSON.stringify(second.doGenerateCalls[0].prompt[0])).toContain("reply in Hinglish");
});

const options = { prompt: [] };
const streaming = (modelId: string, ...parts: LanguageModelV4StreamPart[]) =>
  new MockLanguageModelV4({
    modelId,
    doStream: async () => ({ stream: simulateReadableStream({ chunks: parts }) }),
  });
const text = (delta: string): LanguageModelV4StreamPart => ({ type: "text-delta", id: "1", delta });
async function read(stream: ReadableStream<LanguageModelV4StreamPart>) {
  const parts: LanguageModelV4StreamPart[] = [];
  await stream.pipeTo(new WritableStream({ write: (part) => void parts.push(part) }));
  return parts;
}

test("a stream that breaks before it says anything is replaced", async () => {
  const broken = streaming("a", { type: "stream-start", warnings: [] }, { type: "error", error: "x" });
  const empty = streaming("b", { type: "text-start", id: "1" });
  const good = streaming("c", text("Hel"), text("lo"));
  const { stream } = await fallbackModel([broken, empty, good]).doStream(options);
  expect(await read(stream)).toEqual([text("Hel"), text("lo")]);
});

test("a stream that breaks halfway is not started again by another model", async () => {
  const broken = streaming("a", text("Your order"), { type: "error", error: "x" });
  const second = streaming("b", text("Hello"));
  const { stream } = await fallbackModel([broken, second]).doStream(options);
  expect(await read(stream)).toEqual([text("Your order"), { type: "error", error: "x" }]);
  expect(second.doStreamCalls).toHaveLength(0);
});

test("a silent model is given up after 15 seconds, and a stopped chat is not passed on", async () => {
  vi.useFakeTimers();
  const silent = () =>
    new MockLanguageModelV4({
      modelId: "silent",
      doGenerate: ({ abortSignal }) =>
        new Promise((_, reject) => {
          const giveUp = () => reject(abortSignal!.reason);
          if (abortSignal!.aborted) giveUp();
          else abortSignal!.addEventListener("abort", giveUp);
        }),
    });
  const second = scriptedModel([{ text: "Hello" }], "b");
  const answer = fallbackModel([silent(), second]).doGenerate(options);
  await vi.advanceTimersByTimeAsync(15_000);
  expect((await answer).content[0]).toMatchObject({ text: "Hello" });

  forgetFailures();
  const stop = new AbortController();
  const unused = scriptedModel([{ text: "Hello" }], "b");
  const stopped = fallbackModel([silent(), unused]).doGenerate({
    ...options,
    abortSignal: stop.signal,
  });
  stop.abort();
  await expect(stopped).rejects.toThrow();
  expect(unused.doGenerateCalls).toHaveLength(0);
});

test("a failed model rests, and comes back later", async () => {
  vi.useFakeTimers();
  let works = false;
  const first = scriptedModel([() => (works ? { text: "first" } : usedUp()), { text: "first" }], "a");
  const reply = async () => {
    const second = scriptedModel([{ text: "second" }], "b");
    return (await fallbackModel([first, second]).doGenerate(options)).content[0];
  };
  expect(await reply()).toMatchObject({ text: "second" });
  works = true;
  expect(await reply()).toMatchObject({ text: "second" });
  expect(first.doGenerateCalls).toHaveLength(1);
  vi.advanceTimersByTime(10 * 60_000 + 1);
  expect(await reply()).toMatchObject({ text: "first" });
});

test("when every model fails, the user gets one clear sentence", async () => {
  const models = [scriptedModel([usedUp], "a"), scriptedModel([usedUp], "b")];
  const error = await Promise.resolve(fallbackModel(models).doGenerate(options)).catch((e) => e);
  expect(error).toBeInstanceOf(AllModelsFailed);
  expect(describeModelError(error)).toBe(GENIE_IS_DOWN);
});

test("other Gemini models are the first backups, on the same key", () => {
  vi.stubEnv("GOOGLE_GENERATIVE_AI_API_KEY", "g-key");
  vi.stubEnv("OPENROUTER_API_KEY", "o-key");
  vi.stubEnv("OLLAMA_API_KEY", "");
  vi.stubEnv("GENIE_MODEL", "");
  vi.stubEnv("OPENROUTER_MODEL", "");
  const names = () => availableModels().map(({ modelId }) => modelId);
  expect(names()).toEqual([
    "gemini-3.5-flash-lite",
    "gemini-3.1-flash-lite",
    "gemini-3-flash-preview",
    "nvidia/nemotron-3.5-super-vl:free",
  ]);
  // Never the same model twice.
  vi.stubEnv("GENIE_MODEL", "gemini-3.1-flash-lite");
  expect(names()).toEqual([
    "gemini-3.1-flash-lite",
    "gemini-3-flash-preview",
    "nvidia/nemotron-3.5-super-vl:free",
  ]);
});

/** The two backups over their real API format, with only the network replaced. */
test.each([
  ["OPENROUTER_API_KEY", "https://openrouter.ai/api/v1/chat/completions"],
  ["OLLAMA_API_KEY", "https://ollama.com/v1/chat/completions"],
])("the chat goes on through %s when Gemini is used up", async (key, address) => {
  vi.stubEnv("GOOGLE_GENERATIVE_AI_API_KEY", "g-key");
  vi.stubEnv("OPENROUTER_API_KEY", "");
  vi.stubEnv("OLLAMA_API_KEY", "");
  vi.stubEnv(key, "b-key");
  const seen: { authorization: string | null; body: { messages: unknown[]; tools: unknown[] } }[] = [];
  const deltas = [
    {
      tool_calls: [
        {
          index: 0,
          id: "call_1",
          type: "function",
          function: { name: "add_to_cart", arguments: '{"dish_id":"D0001"}' },
        },
      ],
    },
    { content: "It is in your cart." },
  ];
  vi.stubGlobal("fetch", async (url: string | URL, init: RequestInit) => {
    if (String(url).includes("generativelanguage")) {
      return Response.json(
        { error: { code: 429, message: "requests per day limit", status: "RESOURCE_EXHAUSTED" } },
        { status: 429 },
      );
    }
    expect(String(url)).toBe(address);
    const step = seen.length;
    seen.push({
      authorization: new Headers(init.headers).get("authorization"),
      body: JSON.parse(String(init.body)),
    });
    const events = [
      { choices: [{ index: 0, delta: { role: "assistant", ...deltas[step] } }] },
      { choices: [{ index: 0, delta: {}, finish_reason: step ? "stop" : "tool_calls" }] },
    ].map((event) => `data: ${JSON.stringify({ id: "1", ...event })}\n\n`);
    return new Response(`${events.join("")}data: [DONE]\n\n`, {
      headers: { "content-type": "text/event-stream" },
    });
  });

  const user = await newUser();
  const body = { messages: [{ id: "1", role: "user", parts: [{ type: "text", text: "a dosa" }] }] };
  const response = await chat(request("POST", { token: user.token, body }));
  expect(await response.text()).toContain("It is in your cart.");
  expect((await viewCart(user.id)).items).toHaveLength(1);
  expect(seen).toHaveLength(2);
  expect(seen[0].authorization).toBe("Bearer b-key");
  expect(seen[0].body.tools).toHaveLength(10);
  expect(JSON.stringify(seen[1].body.messages)).toContain("call_1");
});
