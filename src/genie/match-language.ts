import type { LanguageModelV4Middleware } from "@ai-sdk/provider";
import { replyLanguage, type Language } from "@/domain/language";

const REPLY_IN: Record<Language, string> = {
  english: "English. Do not use any Hindi or Hinglish words",
  hinglish: "Hinglish: Hindi in Latin letters, as people type it in a chat",
  hindi: "Hindi, in Devanagari letters (देवनागरी)",
};

/**
 * The model tends to stay in the language a chat started in, even when the user
 * switches. So code works out the language of the latest message and says which
 * one to use, on every request.
 */
export const matchLanguage: LanguageModelV4Middleware = {
  specificationVersion: "v4",
  transformParams: async ({ params }) => {
    const userMessages = params.prompt.flatMap((message) =>
      message.role === "user"
        ? [message.content.map((part) => (part.type === "text" ? part.text : "")).join(" ")]
        : [],
    );
    const reminder = `\n\nWrite this reply in ${REPLY_IN[replyLanguage(userMessages)]}. This holds even if earlier messages used another language. Dish and restaurant names stay as they are.`;
    return {
      ...params,
      prompt: params.prompt.map((message) =>
        message.role === "system"
          ? { ...message, content: message.content + reminder }
          : message,
      ),
    };
  },
};
