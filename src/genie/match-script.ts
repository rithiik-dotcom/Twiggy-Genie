import type { LanguageModelV4Middleware } from "@ai-sdk/provider";
import { isDevanagari } from "@/domain/language";

const REMINDER =
  "\n\nThe user's latest message is in Devanagari. Write your whole reply in Devanagari (देवनागरी), except dish and restaurant names.";

/**
 * The instructions ask for replies in the user's own script, but the model
 * often answers Devanagari in Latin letters. Code can see the script for
 * certain, so it says so. A Devanagari reply is also read aloud correctly.
 */
export const matchScript: LanguageModelV4Middleware = {
  specificationVersion: "v4",
  transformParams: async ({ params }) => {
    const lastUserMessage = params.prompt.findLast(({ role }) => role === "user");
    if (!isDevanagari(JSON.stringify(lastUserMessage?.content ?? ""))) return params;
    return {
      ...params,
      prompt: params.prompt.map((message) =>
        message.role === "system"
          ? { ...message, content: message.content + REMINDER }
          : message,
      ),
    };
  },
};
