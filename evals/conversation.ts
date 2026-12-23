import type { LanguageModelV4 } from "@ai-sdk/provider";
import type { ModelMessage } from "ai";
import { evalProfileInput } from "../src/domain/profile";
import { createGenie } from "../src/genie/agent";
import { findUserByToken } from "../src/server/auth";
import { viewCart } from "../src/server/carts";
import { listOrders } from "../src/server/orders";
import { createEvalUser } from "../src/server/profiles";
import type { Intent, Outcome, ToolCall, Turn } from "./grade";

const MAX_TURNS = 5;
const YES = "Yes, please place the order.";
const YOU_CHOOSE = "You choose for me, within what I asked for.";

export type Usage = {
  inputTokens: number;
  cachedTokens: number;
  outputTokens: number;
  modelCalls: number;
  /** Milliseconds per answer, without time spent waiting for rate limits. */
  turnMs: number[];
};

function refusalCode(output: unknown): string | undefined {
  const result = output as { isError?: boolean; content?: { text?: string }[] };
  if (!result?.isError) return undefined;
  try {
    return JSON.parse(result.content?.[0]?.text ?? "").error.code;
  } catch {
    return "rejected";
  }
}

/** The simulated user's next line, or null when the conversation is over. */
function nextUserLine(intent: Intent, turns: Turn[]): string | null {
  const calls = turns[turns.length - 1].tools;
  if (calls.some((c) => c.name === "place_order" && !c.refused)) return null;
  if (intent.expect.asks_clarifying_question) return null;

  const lastStep = calls.at(-1);
  if (lastStep?.name === "preview_order" && !lastStep.refused) return YES;
  if (lastStep?.refused === "second_confirmation_required") return YES;
  if (lastStep?.refused === "wait_for_user") return YES;
  // Answer an open question once, then let the agent stand or fall.
  return turns.some(({ user }) => user === YOU_CHOOSE) ? null : YOU_CHOOSE;
}

/** Runs one intent with a fresh user, a scripted person and the real agent. */
export async function runIntent(
  intent: Intent,
  model?: LanguageModelV4,
  waitedMs: () => number = () => 0,
) {
  const { profile } = evalProfileInput.parse(intent.profile);
  const { token } = await createEvalUser(profile);
  const user = await findUserByToken(token, "mcp");
  if (!user) throw new Error("The eval user was not created");

  const usage: Usage = {
    inputTokens: 0,
    cachedTokens: 0,
    outputTokens: 0,
    modelCalls: 0,
    turnMs: [],
  };
  const messages: ModelMessage[] = [];
  const turns: Turn[] = [];
  let line: string | null = intent.text;

  while (line !== null && turns.length < MAX_TURNS) {
    messages.push({ role: "user", content: line });
    const genie = await createGenie(user.id, model);
    const started = performance.now() - waitedMs();
    const result = await genie.generate({ messages });
    usage.turnMs.push(Math.round(performance.now() - waitedMs() - started));
    messages.push(...result.responseMessages);

    const tools: ToolCall[] = [];
    for (const step of result.steps) {
      usage.modelCalls += 1;
      usage.inputTokens += step.usage.inputTokens ?? 0;
      usage.cachedTokens += step.usage.inputTokenDetails.cacheReadTokens ?? 0;
      usage.outputTokens += step.usage.outputTokens ?? 0;
      for (const part of step.content) {
        if (part.type === "tool-result") {
          tools.push({
            name: part.toolName,
            input: part.input,
            refused: refusalCode(part.output),
          });
        } else if (part.type === "tool-error") {
          tools.push({ name: part.toolName, input: part.input, refused: "invalid" });
        }
      }
    }
    turns.push({ user: line, reply: result.text, tools });
    line = nextUserLine(intent, turns);
  }

  const outcome: Outcome = {
    turns,
    cart: (await viewCart(user.id)).items,
    orders: await listOrders(user.id),
  };
  return { outcome, usage };
}
