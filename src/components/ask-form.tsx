"use client";

import { ArrowRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { withAsk } from "@/domain/ask";
import { DemoButton } from "./demo-button";

export function AskForm({ examples }: { examples: string[] }) {
  const router = useRouter();
  const [text, setText] = useState("");

  function submit(event: FormEvent) {
    event.preventDefault();
    router.push(withAsk("/signup", text));
  }

  return (
    <form onSubmit={submit}>
      <div className="flex items-center gap-2 rounded-2xl bg-white p-2 shadow-card focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ink">
        <input
          id="ask"
          className="h-12 min-w-0 flex-1 bg-transparent px-3 pt-1 text-lg placeholder:text-muted focus:outline-none"
          aria-label="What would you like to eat?"
          placeholder="What would you like to eat?"
          value={text}
          maxLength={500}
          autoComplete="off"
          onChange={(event) => setText(event.target.value)}
        />
        <button className="button min-h-12">
          <span className="max-sm:sr-only">Ask Genie</span>
          <ArrowRight className="size-5" aria-hidden="true" />
        </button>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {examples.map((example) => (
          <button
            key={example}
            type="button"
            className="min-h-11 rounded-xl border border-ink/35 px-4 pt-2 pb-1.5 text-left text-base leading-snug font-medium hover:border-ink hover:bg-white/50"
            onClick={() => setText(example)}
          >
            {example}
          </button>
        ))}
      </div>
      <div className="mt-6">
        <DemoButton
          ask={text}
          className="min-h-12 rounded-xl bg-ink px-6 pt-0.5 text-lg font-semibold text-white hover:bg-black disabled:opacity-70"
        />
        <span className="ml-4 inline-block">No account needed</span>
      </div>
    </form>
  );
}
