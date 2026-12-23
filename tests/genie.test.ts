import type {
  LanguageModelV4CallOptions,
  LanguageModelV4StreamPart,
} from "@ai-sdk/provider";
import { simulateReadableStream, type ModelMessage } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { beforeAll, expect, test, vi } from "vitest";
import { POST as chat } from "@/app/api/chat/route";
import { getDb } from "@/db/client";
import { seed } from "@/db/seed";
import { createGenie } from "@/genie/agent";
import { listOrders } from "@/server/orders";
import { newUser, request } from "./helpers";
import { scriptedModel, type ScriptStep } from "./scripted-model";

beforeAll(async () => {
  await seed(getDb());
});

const YES: ModelMessage = { role: "user", content: "yes" };
const lastId = (options: LanguageModelV4CallOptions) =>
  JSON.stringify(options.prompt).match(/cnf_[\w-]+/g)!.at(-1)!;
const placeLatest: ScriptStep = (options) => ({
  tool: "place_order",
  input: { confirmation_id: lastId(options) },
});

test("orders over two turns through the MCP tools", async () => {
  const user = await newUser();
  const model = scriptedModel([
    { tool: "add_to_cart", input: { dish_id: "D0001" } },
    { tool: "preview_order", input: {} },
    { text: "One Mysore Masala Dosa, ₹343. Shall I order?" },
    placeLatest,
    { text: "Done!" },
  ]);
  const messages: ModelMessage[] = [{ role: "user", content: "a dosa" }];
  const first = await (await createGenie(user.id, [model])).generate({ messages });
  expect(await listOrders(user.id)).toHaveLength(0);

  messages.push(...first.responseMessages, YES);
  await (await createGenie(user.id, [model])).generate({ messages });
  expect(await listOrders(user.id)).toMatchObject([{ status: "PLACED", total: 343 }]);
});

test("a model that answers its own preview is stopped", async () => {
  const user = await newUser();
  const model = scriptedModel([
    { tool: "add_to_cart", input: { dish_id: "D0001" } },
    { tool: "preview_order", input: {} },
    placeLatest,
    { text: "Shall I order?" },
  ]);
  const genie = await createGenie(user.id, [model]);
  const result = await genie.generate({ prompt: "a dosa, just order it" });
  expect(JSON.stringify(result.responseMessages)).toContain("wait_for_user");
  expect(await listOrders(user.id)).toHaveLength(0);
});

test("a model cannot give the second yes above ₹2,000 by itself", async () => {
  const user = await newUser();
  const model = scriptedModel([
    { tool: "add_to_cart", input: { dish_id: "D0001", quantity: 6 } },
    { tool: "preview_order", input: {} },
    { text: "₹2,058. Shall I order?" },
    placeLatest,
    placeLatest,
    { text: "That is above ₹2,000. Are you sure?" },
    placeLatest,
    { text: "Done!" },
  ]);
  const messages: ModelMessage[] = [{ role: "user", content: "6 dosas" }];
  for (const expected of [0, 0, 1]) {
    const genie = await createGenie(user.id, [model]);
    const result = await genie.generate({ messages });
    messages.push(...result.responseMessages, YES);
    expect(await listOrders(user.id)).toHaveLength(expected);
  }
});

test("Genie is told to answer in the language of the latest message", async () => {
  const user = await newUser();
  const model = scriptedModel([{ text: "1" }, { text: "2" }]);
  const genie = await createGenie(user.id, [model]);
  const messages: ModelMessage[] = [
    { role: "user", content: "kuch accha sa mangwa do" },
    { role: "assistant", content: "Aap kya khana chahenge?" },
    { role: "user", content: "something spicy under 300" },
  ];
  await genie.generate({ messages: messages.slice(0, 1) });
  await genie.generate({ messages });
  const [before, after] = model.doGenerateCalls.map(({ prompt }) =>
    JSON.stringify(prompt[0]),
  );
  expect(before).toContain("Write this reply in Hinglish");
  expect(after).toContain("Write this reply in English");
});

test("an empty answer is asked for once more", async () => {
  const user = await newUser();
  const model = scriptedModel([{ text: "" }, { text: "Hello!" }]);
  const genie = await createGenie(user.id, [model]);
  expect((await genie.generate({ prompt: "hi" })).text).toBe("Hello!");
  const [first, second] = model.doGenerateCalls;
  expect(second.prompt).toHaveLength(first.prompt.length + 1);
  expect(JSON.stringify(second.prompt.at(-1))).toContain("does not confirm");
});

test("an empty stream is asked for once more, and text is not lost", async () => {
  const user = await newUser();
  const answers = [[], ["Hel", "lo!"]];
  const model = new MockLanguageModelV4({
    doStream: async () => ({
      stream: simulateReadableStream<LanguageModelV4StreamPart>({
        chunks: [
          { type: "stream-start", warnings: [] },
          { type: "text-start", id: "1" },
          ...answers
            .shift()!
            .map((delta) => ({ type: "text-delta" as const, id: "1", delta })),
          { type: "text-end", id: "1" },
          {
            type: "finish",
            finishReason: { unified: "stop", raw: undefined },
            usage: {
              inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
              outputTokens: { total: 1, text: 1, reasoning: 0 },
            },
          },
        ],
      }),
    }),
  });
  const genie = await createGenie(user.id, [model]);
  const result = await genie.stream({ prompt: "hi" });
  expect(await result.text).toBe("Hello!");
  expect(model.doStreamCalls).toHaveLength(2);
});

test("the model is told each result once, not twice", async () => {
  const user = await newUser();
  const model: MockLanguageModelV4 = scriptedModel([
    { tool: "view_cart", input: {} },
    { text: "Empty." },
  ]);
  await (await createGenie(user.id, [model])).generate({ prompt: "cart?" });
  const prompt = JSON.stringify(model.doGenerateCalls[1].prompt);
  expect(prompt.match(/eta_minutes/g)).toHaveLength(1);
});

test("the chat endpoint needs a login, a key and a real message", async () => {
  const message = (text: string) => ({
    messages: [{ id: "1", role: "user", parts: [{ type: "text", text }] }],
  });
  expect((await chat(request("POST", { body: message("hi") }))).status).toBe(401);

  const { token } = await newUser();
  vi.stubEnv("GOOGLE_GENERATIVE_AI_API_KEY", "");
  expect((await chat(request("POST", { token, body: message("hi") }))).status).toBe(503);
  vi.stubEnv("GOOGLE_GENERATIVE_AI_API_KEY", "test");
  for (const body of [message(""), message("x".repeat(3000)), { messages: [{}] }]) {
    expect((await chat(request("POST", { token, body }))).status).toBe(400);
  }
  vi.unstubAllEnvs();
});
