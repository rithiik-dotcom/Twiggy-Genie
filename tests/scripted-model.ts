import type {
  LanguageModelV4CallOptions,
  LanguageModelV4GenerateResult,
} from "@ai-sdk/provider";
import { MockLanguageModelV4 } from "ai/test";

type Reply = { text: string } | { tool: string; input: object };
export type ScriptStep = Reply | ((options: LanguageModelV4CallOptions) => Reply);

/** A stand-in for a model that plays fixed steps, so tests need no key. */
export function scriptedModel(steps: ScriptStep[], modelId = "script") {
  let next = 0;
  return new MockLanguageModelV4({
    modelId,
    doGenerate: async (options): Promise<LanguageModelV4GenerateResult> => {
      const step = steps[next++];
      if (!step) throw new Error("The script has no more steps");
      const reply = typeof step === "function" ? step(options) : step;
      const isTool = "tool" in reply;
      return {
        content: [
          isTool
            ? {
                type: "tool-call",
                toolCallId: `call-${next}`,
                toolName: reply.tool,
                input: JSON.stringify(reply.input),
              }
            : { type: "text", text: reply.text },
        ],
        finishReason: { unified: isTool ? "tool-calls" : "stop", raw: undefined },
        usage: {
          inputTokens: {
            total: 100,
            noCache: 100,
            cacheRead: undefined,
            cacheWrite: undefined,
          },
          outputTokens: { total: 10, text: 10, reasoning: undefined },
        },
        warnings: [],
      };
    },
  });
}
