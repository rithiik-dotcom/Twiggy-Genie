import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { GET as mcpGet, POST as mcp } from "@/app/mcp/route";
import { newUser } from "./helpers";

/** The official MCP client, talking to our route without a network. */
export async function newClient(token: string) {
  const client = new Client({ name: "test", version: "1.0.0" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL("http://localhost/mcp"), {
      requestInit: { headers: { Authorization: `Bearer ${token}` } },
      fetch: async (url, init) => {
        const incoming = new Request(url, init);
        return incoming.method === "POST" ? mcp(incoming) : mcpGet();
      },
    }),
  );
  return client;
}

export async function connect(token: string) {
  const client = await newClient(token);
  // Listing tools makes the client check every result against its schema.
  await client.listTools();

  return async (name: string, args: Record<string, unknown> = {}) => {
    const result = await client.callTool({ name, arguments: args });
    const [block] = result.content as { text: string }[];
    return result.isError ? parseError(block.text) : JSON.parse(block.text);
  };
}

function parseError(text: string) {
  try {
    return JSON.parse(text);
  } catch {
    return { error: { code: "rejected_by_schema", message: text } };
  }
}

export const connectAs = async (profile: object = {}) =>
  connect((await newUser(profile)).token);
