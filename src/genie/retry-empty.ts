import type {
  LanguageModelV4CallOptions,
  LanguageModelV4Middleware,
} from "@ai-sdk/provider";
import { peek, saysSomething } from "./peek";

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
    const { first: said, stream } = await peek(first.stream);
    return said ? { ...first, stream } : model.doStream(withNote(params));
  },
};
