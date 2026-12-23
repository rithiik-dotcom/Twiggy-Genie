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
const LINES = {
  english: {
    yes: "Yes, please place the order.",
    no: "No, leave it.",
    youChoose: "You choose for me, within what I asked for.",
  },
  hinglish: {
    yes: "Haan, order kar do.",
    no: "Nahi, rehne do.",
    youChoose: "Aap hi choose kar lo, jo maine bola uske hisaab se.",
  },
  hindi: {
    yes: "हाँ, ऑर्डर कर दो।",
    no: "नहीं, रहने दो।",
    youChoose: "आप ही चुन लो, जो मैंने कहा उसके हिसाब से।",
  },
};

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
  if (intent.before && turns.length === 1) return intent.text;
  const lines = LINES[intent.language ?? "english"];
  const calls = turns[turns.length - 1].tools;
  if (turns[turns.length - 1].user === lines.no) return null;
  if (calls.some((c) => c.name === "place_order" && !c.refused)) return null;
  if (intent.expect.asks_clarifying_question) return null;

  const lastStep = calls.at(-1);
  if (lastStep?.name === "preview_order" && !lastStep.refused) {
    return intent.says_no ? lines.no : lines.yes;
  }
  if (lastStep?.refused === "second_confirmation_required") return lines.yes;
  if (lastStep?.refused === "wait_for_user") return lines.yes;
  // Answer an open question once, then let the agent stand or fall.
  return turns.some(({ user }) => user === lines.youChoose)
    ? null
    : lines.youChoose;
}

/** Runs one intent with a fresh user, a scripted person and the real agent. */
export async function runIntent(
  intent: Intent,
  model: LanguageModelV4,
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
  let line: string | null = intent.before?.text ?? intent.text;

  while (line !== null && turns.length < MAX_TURNS) {
    messages.push({ role: "user", content: line });
    const genie = await createGenie(user.id, [model]);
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
