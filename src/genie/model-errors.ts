import { APICallError, RetryError } from "ai";
import { AllModelsFailed } from "./fallback";

export const GENIE_IS_DOWN =
  "Genie is not available right now. Please order from the menus, or try again in a few minutes";

/** Turns a failed model call into one sentence for the user. */
export function describeModelError(error: unknown) {
  console.error(error);
  const cause = RetryError.isInstance(error) ? error.lastError : error;
  if (cause instanceof AllModelsFailed) return GENIE_IS_DOWN;
  if (APICallError.isInstance(cause) && cause.statusCode === 429) {
    if (/per.?day|daily/i.test(cause.message)) return GENIE_IS_DOWN;
    return "Genie is getting too many requests right now. Try again in a minute";
  }
  return "Genie could not answer. Please try again";
}
