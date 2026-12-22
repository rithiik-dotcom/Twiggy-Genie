"use client";

import { useState } from "react";

export function McpToken() {
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function create() {
    setError(null);
    try {
      const response = await fetch("/api/mcp-token", { method: "POST" });
      const data = await response.json();
      if (response.ok) setToken(data.token);
      else setError(data.error.message);
    } catch {
      setError("Could not create a token. Try again");
    }
  }

  return (
    <section className="mt-10 border-t border-stone-200 pt-6">
      <h2 className="text-lg font-semibold">Order from your AI assistant</h2>
      <p className="mt-1 text-sm text-stone-600">
        Create a token and add it to an MCP app such as Cursor. It lasts 30
        days. Creating a new one cancels the old one.
      </p>
      {token && (
        <label className="mt-4 block text-sm font-medium">
          Copy it now. It will not be shown again
          <input
            className="field font-mono text-xs"
            readOnly
            value={token}
            onFocus={(event) => event.currentTarget.select()}
          />
        </label>
      )}
      {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
      <button type="button" className="button-secondary mt-4" onClick={create}>
        {token ? "Create another token" : "Create token"}
      </button>
    </section>
  );
}
