"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { withAsk } from "@/domain/ask";
import { call } from "./api";

/** Starts a fresh guest account and opens the chat. */
export function DemoButton({ className, ask = "" }: { className: string; ask?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function start() {
    setBusy(true);
    const { error } = await call("POST", "/api/auth/demo");
    if (error) {
      setProblem(error.message);
      setBusy(false);
      return;
    }
    router.push(withAsk("/chat", ask));
    router.refresh();
  }

  return (
    <>
      <button type="button" className={`${className} ${busy ? "shimmer" : ""}`} disabled={busy} onClick={start}>
        {busy ? "Opening the demo…" : "Try the demo"}
      </button>
      {problem && <p role="alert" className="mt-2 text-chilli">{problem}.</p>}
    </>
  );
}
