"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { call } from "./api";

export function McpToken({ url }: { url: string }) {
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  async function create() {
    const reply = await call<{ token: string }>("POST", "/api/mcp-token");
    setError(reply.error?.message ?? null);
    setCopied(null);
    if (reply.data) setToken(reply.data.token);
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(text);
    } catch {
      setError("Your browser did not allow copying. Select the text instead");
    }
  }

  const row = (label: string, value: string) => (
    <div>
      <label className="block font-semibold">
        {label}
        <span className="mt-1.5 flex gap-2">
          <input
            className="field mt-0 min-w-0 flex-1 font-mono text-base"
            readOnly
            value={value}
            onFocus={(event) => event.currentTarget.select()}
          />
          <button type="button" className="button-secondary shrink-0" onClick={() => copy(value)}>
            {copied === value ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
            {copied === value ? "Copied" : "Copy"}
          </button>
        </span>
      </label>
    </div>
  );

  return (
    <section className="card p-5 sm:p-6">
      <h2 className="text-2xl">Order from another assistant</h2>
      <p className="mt-1 text-muted">
        Add Twiggy to Claude, Cursor or any MCP app with this address and a
        personal token. A token lasts 30 days, and a new one cancels the old one.
      </p>
      <div className="mt-5 space-y-4">
        {row("Server address", url)}
        {token && row("Your token. Copy it now, it is shown only once", token)}
      </div>
      {error && <p role="alert" className="mt-3 text-chilli">{error}.</p>}
      <button type="button" className="button-secondary mt-5" onClick={create}>
        {token ? "Create another token" : "Create token"}
      </button>
    </section>
  );
}
