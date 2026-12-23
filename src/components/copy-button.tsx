"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";

export function CopyButton({ text, label = "Copy", disabled }: { text: string; label?: string; disabled?: boolean }) {
  const [copied, setCopied] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(text);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }

  const done = copied === text;
  const Icon = done ? Check : Copy;
  return (
    <button type="button" className="button-secondary shrink-0" onClick={copy} disabled={disabled}>
      <Icon className="size-4" aria-hidden="true" />
      <span aria-live="polite">{failed ? "Select it and copy" : done ? "Copied" : label}</span>
    </button>
  );
}
