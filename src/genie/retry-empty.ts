import type {
  LanguageModelV4Content,
  LanguageModelV4Middleware,
  LanguageModelV4StreamPart,
} from "@ai-sdk/provider";

const saysSomething = (part: LanguageModelV4Content) =>
  part.type === "tool-call" || (part.type === "text" && part.text.trim() !== "");

const startsSomething = (part: LanguageModelV4StreamPart) =>
  part.type === "error" ||
  part.type === "tool-call" ||
  part.type === "tool-input-start" ||
  (part.type === "text-delta" && part.delta.trim() !== "");

/**
 * Gemini sometimes ends its turn without any text or tool call, which would
 * leave the user looking at nothing. This asks it once more.
 */
export const retryEmpty: LanguageModelV4Middleware = {
  specificationVersion: "v4",

  wrapGenerate: async ({ doGenerate }) => {
    const first = await doGenerate();
    return first.content.some(saysSomething) ? first : doGenerate();
  },

  wrapStream: async ({ doStream }) => {
    const first = await doStream();
    const reader = first.stream.getReader();
    const held: LanguageModelV4StreamPart[] = [];
    // Hold parts back only until we know that this answer is not empty.
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return doStream();
      held.push(value);
      if (startsSomething(value)) break;
    }
    const stream = new ReadableStream<LanguageModelV4StreamPart>({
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
    return { ...first, stream };
  },
};
