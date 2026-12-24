"use client";

import { ArrowRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { withAsk } from "@/domain/ask";
import { DemoButton } from "./demo-button";

const TYPE_MS = 65;
/** Letters worth of time to read a finished example. */
const PAUSE = 26;

/** Types the examples into the empty box, one after another. */
function useTypedExample(examples: string[], on: boolean) {
  const [typed, setTyped] = useState<string | null>(null);
  useEffect(() => {
    if (!on || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let example = 0;
    let letters = 0;
    const timer = setInterval(() => {
      if (document.hidden) return;
      letters += 1;
      if (letters > examples[example].length + PAUSE) {
        example = (example + 1) % examples.length;
        letters = 0;
      }
      setTyped(examples[example].slice(0, letters));
    }, TYPE_MS);
    return () => clearInterval(timer);
  }, [examples, on]);
  return on ? typed : null;
}

export function AskForm({ examples }: { examples: string[] }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [focused, setFocused] = useState(false);
  const typed = useTypedExample(examples, text === "" && !focused);

  function submit(event: FormEvent) {
    event.preventDefault();
    router.push(withAsk("/signup", text));
  }

  return (
    <form onSubmit={submit}>
      <div className="flex items-center gap-2 rounded-2xl bg-paper p-2 shadow-card focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ink">
        <input
          id="ask"
          className="h-12 min-w-0 flex-1 bg-transparent px-3 pt-1 text-lg placeholder:text-muted focus:outline-none"
          aria-label="What would you like to eat?"
          placeholder={typed || "What would you like to eat?"}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          value={text}
          maxLength={500}
          autoComplete="off"
          onChange={(event) => setText(event.target.value)}
        />
        <button className="button group min-h-12">
          <span className="max-sm:sr-only">Ask Genie</span>
          <ArrowRight className="size-5 transition-transform group-hover:translate-x-1" aria-hidden="true" />
        </button>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {examples.map((example) => (
          <button
            key={example}
            type="button"
            className="min-h-11 rounded-xl border border-ink/35 px-4 pt-2 pb-1.5 text-left text-base leading-snug font-medium hover:border-ink hover:bg-paper/50"
            onClick={() => setText(example)}
          >
            {example}
          </button>
        ))}
      </div>
      <div className="mt-6">
        <DemoButton
          ask={text}
          className="min-h-12 rounded-xl bg-night px-6 pt-0.5 text-lg font-semibold text-white hover:bg-black disabled:opacity-70"
        />
        <span className="ml-4 inline-block">No account needed</span>
      </div>
    </form>
  );
}
