import type { LanguageModelV4 } from "@ai-sdk/provider";
import { APICallError, wrapLanguageModel } from "ai";

const MAX_TRIES = 6;
const BUSY_WAIT_MS = 20_000;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Keeps an eval run inside the free tier. It spaces out calls and waits when
 * Google says it is busy (503) or over the limit (429). `waitedMs` is that lost
 * time, including the failed calls, so it can be left out of the latency.
 */
export function pacedModel(model: LanguageModelV4, callsPerMinute: number) {
  let nextCallAt = 0;
  let waited = 0;
  const paced = wrapLanguageModel({
    model,
    middleware: {
      specificationVersion: "v4",
      wrapGenerate: async ({ doGenerate }) => {
        for (let attempt = 1; ; attempt++) {
          const arrived = performance.now();
          await sleep(Math.max(0, nextCallAt - arrived));
          const started = performance.now();
          nextCallAt = started + 60_000 / callsPerMinute;
          waited += started - arrived;
          try {
            return await doGenerate();
          } catch (error) {
            const busy =
              APICallError.isInstance(error) &&
              (error.statusCode === 429 || error.statusCode === 503) &&
              // The daily limit does not clear by waiting a few seconds.
              !/per day/i.test(error.message);
            if (!busy || attempt === MAX_TRIES) throw error;
            await sleep(BUSY_WAIT_MS);
            waited += performance.now() - started;
          }
        }
      },
    },
  });
  return { model: paced, waitedMs: () => waited };
}
