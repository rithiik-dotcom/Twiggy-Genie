import { APICallError, RetryError } from "ai";

/** Turns a failed model call into one sentence for the user. */
export function describeModelError(error: unknown) {
  console.error(error);
  const cause = RetryError.isInstance(error) ? error.lastError : error;
  if (APICallError.isInstance(cause) && cause.statusCode === 429) {
    return "Genie is getting too many requests right now. Try again in a minute";
  }
  return "Genie could not answer. Please try again";
}
