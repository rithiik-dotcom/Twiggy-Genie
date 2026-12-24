import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { createMcpServer } from "@/mcp/server";
import { findBearerUser } from "@/server/auth";
import { countMcpCall } from "@/server/limits";

// Browser-based MCP clients need these. Any origin is safe here, because a
// request must carry a token and cookies are never read.
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "Authorization, Content-Type, Accept, MCP-Protocol-Version, Mcp-Session-Id, Last-Event-ID",
};

function rpcError(status: number, message: string, headers = {}) {
  return Response.json(
    { jsonrpc: "2.0", error: { code: -32000, message }, id: null },
    { status, headers: { ...CORS, ...headers } },
  );
}

/**
 * Streamable HTTP without sessions: each request brings its own token and gets
 * its own server, so any serverless instance can answer it.
 */
export async function POST(request: Request) {
  const user = await findBearerUser(request);
  if (!user) {
    return rpcError(401, "Send a valid token as Authorization: Bearer <token>", {
      "WWW-Authenticate": "Bearer",
    });
  }
  const wait = await countMcpCall(user.id);
  if (wait !== null) {
    return rpcError(429, `Too many requests. Try again in ${wait} seconds`, {
      "Retry-After": String(wait),
    });
  }
  const transport = new WebStandardStreamableHTTPServerTransport({
    enableJsonResponse: true,
  });
  await createMcpServer(user.id).connect(transport);
  const response = await transport.handleRequest(request);
  for (const [name, value] of Object.entries(CORS)) {
    response.headers.set(name, value);
  }
  return response;
}

const notAllowed = () =>
  rpcError(405, "Only POST is supported", { Allow: "POST, OPTIONS" });

export { notAllowed as DELETE, notAllowed as GET };

export const OPTIONS = () => new Response(null, { status: 204, headers: CORS });
