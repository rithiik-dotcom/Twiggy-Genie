type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export type AssistantApp = "claude" | "cursor";

function twiggyEntry(app: AssistantApp, url: string, token: string): Json {
  if (app === "cursor") {
    return { url, headers: { Authorization: `Bearer ${token}` } };
  }
  // Claude Desktop's file only starts local programs, so mcp-remote connects.
  // The token sits in env because spaces in args break on Windows.
  return {
    command: "npx",
    args: ["-y", "mcp-remote", url, "--header", "Authorization:${AUTH}"],
    env: { AUTH: `Bearer ${token}` },
  };
}

/**
 * The whole settings file with Twiggy added. Everything already in the file is
 * kept, so nobody has to find the right place between the brackets.
 */
export function addTwiggy(
  existing: string,
  app: AssistantApp,
  url: string,
  token: string,
): { file: string; problem?: undefined } | { file?: undefined; problem: string } {
  // Windows editors can put an invisible mark at the start of a file.
  const text = existing.replace(/^\uFEFF/, "").trim();
  let settings: unknown = {};
  if (text) {
    try {
      settings = JSON.parse(text);
    } catch {
      return {
        problem:
          "This is not a complete settings file. Copy everything in it, from the first { to the last }",
      };
    }
  }
  const servers = isObject(settings) ? (settings.mcpServers ?? {}) : null;
  if (!isObject(settings) || !isObject(servers)) {
    return { problem: "This does not look like an MCP settings file" };
  }
  const merged = {
    ...settings,
    mcpServers: { ...servers, twiggy: twiggyEntry(app, url, token) },
  };
  return { file: JSON.stringify(merged, null, 2) };
}

export const claudeCodeCommand = (url: string, token: string) =>
  `claude mcp add --transport http twiggy ${url} --header "Authorization: Bearer ${token}"`;
