import type { LanguageModelV4, LanguageModelV4CallOptions } from "@ai-sdk/provider";
import { APICallError, wrapLanguageModel } from "ai";
import { peek, saysSomething } from "./peek";
import { retryEmpty } from "./retry-empty";

/** How long a model may stay silent before the next one gets the question. */
const PATIENCE_MS = 15_000;
const REST_MS = 60_000;
/** A daily limit does not clear in a minute. */
const LONG_REST_MS = 10 * 60_000;

/** Models that failed lately, and when to try them again. */
const restingUntil = new Map<string, number>();
const nameOf = (model: LanguageModelV4) => `${model.provider}/${model.modelId}`;

export const forgetFailures = () => restingUntil.clear();

export class AllModelsFailed extends Error {
  constructor(readonly errors: unknown[]) {
    super(`Every model failed: ${errors.map(reason).join(" | ")}`);
  }
}

function reason(error: unknown) {
  const status = APICallError.isInstance(error) ? `${error.statusCode} ` : "";
  return (status + (error instanceof Error ? error.message : String(error))).slice(0, 200);
}

function rest(model: LanguageModelV4, error: unknown) {
  const isDaily = error instanceof Error && /per.?day|daily/i.test(error.message);
  restingUntil.set(nameOf(model), Date.now() + (isDaily ? LONG_REST_MS : REST_MS));
  console.warn(`${nameOf(model)} failed: ${reason(error)}`);
}

/**
 * One model made of several: when one fails, the next one gets the same request.
 *
 * A switch cannot repeat a tool call. Tools run between requests, never inside
 * one, so the next model gets a history with every finished call and result. And
 * it only happens before a model has said anything: once part of an answer or a
 * tool call is out, an error is passed on instead.
 *
 * Make a new one for each user message. It never goes back to an earlier model,
 * so one answer is not passed to and fro.
 */
export function fallbackModel(models: LanguageModelV4[]): LanguageModelV4 {
  const awake = models.filter((model) => (restingUntil.get(nameOf(model)) ?? 0) <= Date.now());
  // When all of them failed lately, trying is better than giving up.
  const line = (awake.length > 0 ? awake : models).map((model) =>
    wrapLanguageModel({ model, middleware: retryEmpty }),
  );
  let current = 0;

  async function firstToAnswer<Result>(
    options: LanguageModelV4CallOptions,
    ask: (model: LanguageModelV4, options: LanguageModelV4CallOptions) => Promise<Result>,
  ) {
    const errors: unknown[] = [];
    for (; current < line.length; current++) {
      const model = line[current];
      const isLast = current === line.length - 1;
      const silence = new AbortController();
      const timer = isLast
        ? undefined
        : setTimeout(() => silence.abort(new Error("No answer in time")), PATIENCE_MS);
      const { abortSignal } = options;
      try {
        return await ask(model, {
          ...options,
          abortSignal: abortSignal
            ? AbortSignal.any([abortSignal, silence.signal])
            : silence.signal,
        });
      } catch (error) {
        // The user pressed Stop or left. No other model should answer.
        if (abortSignal?.aborted) throw error;
        // A single model keeps its own error, so the usual retries still work.
        if (models.length === 1) throw error;
        rest(model, error);
        errors.push(error);
        if (isLast) throw new AllModelsFailed(errors);
      } finally {
        clearTimeout(timer);
      }
    }
    throw new AllModelsFailed(errors);
  }

  return {
    specificationVersion: "v4",
    provider: "twiggy",
    modelId: line.map(({ modelId }) => modelId).join(","),
    supportedUrls: {},
    doGenerate: (options) =>
      firstToAnswer(options, async (model, own) => {
        const result = await model.doGenerate(own);
        if (!result.content.some(saysSomething)) throw new Error("Empty answer");
        return result;
      }),
    doStream: (options) =>
      firstToAnswer(options, async (model, own) => {
        const result = await model.doStream(own);
        const { first, stream } = await peek(result.stream);
        if (!first) throw new Error("Empty answer");
        if (first.type === "error") throw first.error;
        return { ...result, stream };
      }),
  };
}
