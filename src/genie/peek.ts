import type { LanguageModelV4Content, LanguageModelV4StreamPart } from "@ai-sdk/provider";

type Part = LanguageModelV4StreamPart;

export const saysSomething = (part: LanguageModelV4Content) =>
  part.type === "tool-call" || (part.type === "text" && part.text.trim() !== "");

const startsSomething = (part: Part) =>
  part.type === "error" ||
  part.type === "tool-call" ||
  part.type === "tool-input-start" ||
  (part.type === "text-delta" && part.delta.trim() !== "");

/**
 * Reads a model's stream until it says something or ends, without losing any
 * of it. Until that moment nobody has seen the answer, so it can be replaced.
 * `first` is undefined when the stream ended without saying anything.
 */
export async function peek(source: ReadableStream<Part>) {
  const reader = source.getReader();
  const held: Part[] = [];
  let first: Part | undefined;
  while (!first) {
    const { done, value } = await reader.read();
    if (done) break;
    held.push(value);
    if (startsSomething(value)) first = value;
  }
  const stream = new ReadableStream<Part>({
    start(controller) {
      for (const part of held) controller.enqueue(part);
    },
    async pull(controller) {
      const { done, value } = await reader.read();
      if (done) controller.close();
      else controller.enqueue(value);
    },
    cancel: (reason) => reader.cancel(reason),
  });
  return { first, stream };
}
