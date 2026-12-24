import { Bot } from "lucide-react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { ConnectAssistant } from "@/components/connect-assistant";
import { Genie } from "@/components/art/genie";
import { Page } from "@/components/motion/page";
import { nth, Words } from "@/components/motion/text";
import { mcpTokenExpiry } from "@/server/auth";
import { requirePageProfile } from "@/server/page-user";

export const metadata: Metadata = { title: "Connect your AI" };

export default async function ConnectPage() {
  const { user } = await requirePageProfile();
  const [expiry, requestHeaders] = await Promise.all([mcpTokenExpiry(user.id), headers()]);
  const host = requestHeaders.get("host") ?? "";
  const protocol = requestHeaders.get("x-forwarded-proto") ?? "http";
  return (
    <Page>
      <main className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-3xl px-4 py-8 sm:py-10">
          <div className="mb-6 flex items-center" aria-hidden="true">
            <span className="deal-in grid size-16 place-items-center rounded-2xl bg-night text-white">
              <Bot className="size-9" />
            </span>
            <svg viewBox="0 0 180 40" className="mx-3 w-36 overflow-visible">
              <path d="M0 20 C 60 -12, 120 52, 180 20" fill="none" stroke="var(--color-line)" strokeWidth="4" strokeLinecap="round" strokeDasharray="1 10" />
              {[0, 1, 2].map((i) => (
                <circle key={i} r="7" className="signal" style={nth(i)} fill={["var(--action)", "var(--brand)", "#1c7440"][i]} />
              ))}
            </svg>
            <Genie mood="wave" className="deal-in w-20" />
          </div>
          <h1 className="text-4xl leading-tight">
            <Words text="Connect your AI" />
          </h1>
          <p className="rise-in mt-1 max-w-xl text-muted" style={nth(3)}>
            Order from Claude, Cursor or any app that supports MCP. It uses this
            account, so your diet, allergies and cart come along.
          </p>
          <ConnectAssistant url={`${protocol}://${host}/mcp`} tokenExpiry={expiry?.toISOString() ?? null} />
        </div>
      </main>
    </Page>
  );
}
