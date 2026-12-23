import type {
  LanguageModelV4CallOptions,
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

const withNote = (
  params: LanguageModelV4CallOptions,
): LanguageModelV4CallOptions => ({
  ...params,
  prompt: [
    ...params.prompt,
    {
      role: "user",
      content: [
        {
          type: "text",
          text: "(Automatic note, not from the user: your last answer was empty. Reply to the user's last message now, with a tool call or with text. This note does not confirm any order.)",
        },
      ],
    },
  ],
});

/**
 * Gemini sometimes ends its turn without any text or tool call, which would
 * leave the user looking at nothing. The same request often gets the same empty
 * answer, so this asks once more with a note added. The note is only sent to the
 * model: it is not saved in the chat, and it cannot confirm an order.
 */
export const retryEmpty: LanguageModelV4Middleware = {
  specificationVersion: "v4",

  wrapGenerate: async ({ doGenerate, model, params }) => {
    const first = await doGenerate();
    return first.content.some(saysSomething) 
      ? first
      : model.doGenerate(withNote(params));
  },

  wrapStream: async ({ doStream, model, params }) => {
    const first = await doStream();
    const reader = first.stream.getReader();
    const held: LanguageModelV4StreamPart[] = [];
    // Hold parts back only until we know that this answer is not empty.
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return model.doStream(withNote(params));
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
