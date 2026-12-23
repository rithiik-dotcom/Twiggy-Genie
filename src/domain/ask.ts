/**
 * Carries what someone typed on the home page through sign up and the first
 * profile, so it is still there when they reach the chat.
 */
export const withAsk = (path: string, ask: string | string[] | undefined) =>
  typeof ask === "string" && ask.trim()
    ? `${path}?ask=${encodeURIComponent(ask)}`
    : path;
