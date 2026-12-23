import type { Metadata } from "next";
import { headers } from "next/headers";
import { ConnectAssistant } from "@/components/connect-assistant";
import { mcpTokenExpiry } from "@/server/auth";
import { requirePageProfile } from "@/server/page-user";

export const metadata: Metadata = { title: "Connect your AI" };

export default async function ConnectPage() {
  const { user } = await requirePageProfile();
  const [expiry, requestHeaders] = await Promise.all([mcpTokenExpiry(user.id), headers()]);
  const host = requestHeaders.get("host") ?? "";
  const protocol = requestHeaders.get("x-forwarded-proto") ?? "http";
  return (
    <main className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-3xl px-4 py-8 sm:py-10">
        <h1 className="text-4xl leading-tight">Connect your AI</h1>
        <p className="mt-1 max-w-xl text-muted">
          Order from Claude, Cursor or any app that supports MCP. It uses this
          account, so your diet, allergies and cart come along.
        </p>
        <ConnectAssistant url={`${protocol}://${host}/mcp`} tokenExpiry={expiry?.toISOString() ?? null} />
      </div>
    </main>
  );
}
