"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type DynamicToolUIPart } from "ai";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { CartPanel } from "./cart-panel";
import { ToolCall, toolData } from "./tool-call";

const EXAMPLES = [
  "Something spicy under ₹300 in 30 minutes",
  "Mujhe kuch meetha chahiye",
  "Chicken biryani for two",
];

/** API errors arrive as JSON text. Stream errors are already plain. */
function errorText({ message }: Error) {
  try {
    return JSON.parse(message).error.message as string;
  } catch {
    return message || "Genie could not answer. Please try again";
  }
}

const isTool = (part: { type: string }): part is DynamicToolUIPart =>
  part.type === "dynamic-tool";

export function Chat() {
  const { messages, sendMessage, regenerate, status, stop, error } = useChat({
    transport: new DefaultChatTransport({ api: "/api/chat" }),
  });
  const [draft, setDraft] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const busy = status === "submitted" || status === "streaming";

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [messages, status]);

  const calls = messages.flatMap(({ parts }) => parts.filter(isTool));
  const finishedCalls = calls.filter((call) => toolData(call)).length;

  // Offer a one-tap yes while the last reply ends on an unanswered preview.
  const lastMessage = messages.at(-1);
  const lastCall =
    lastMessage?.role === "assistant"
      ? lastMessage.parts.findLast(isTool)
      : undefined;
  const lastResult = lastCall && toolData(lastCall);
  const awaitingYes =
    !busy &&
    ((lastCall?.toolName === "preview_order" && !lastResult?.error) ||
      lastResult?.error?.code === "second_confirmation_required");

  function send(text: string) {
    if (busy || !text.trim()) return;
    void sendMessage({ text: text.trim() });
    setDraft("");
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    send(draft);
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col-reverse gap-4 pb-4 md:flex-row">
      <section className="flex min-h-0 flex-1 flex-col">
        <div className="flex-1 space-y-4 overflow-y-auto pr-1" aria-live="polite">
          {messages.length === 0 && (
            <div>
              <p className="text-2xl font-semibold tracking-tight">
                What would you like to eat?
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                {EXAMPLES.map((example) => (
                  <button
                    key={example}
                    type="button"
                    className="button-secondary text-sm"
                    onClick={() => send(example)}
                  >
                    {example}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((message) => (
            <div
              key={message.id}
              className={
                message.role === "user"
                  ? "ml-auto w-fit max-w-[85%] rounded-xl bg-green-800 px-4 py-2 text-white"
                  : "max-w-[95%]"
              }
            >
              {message.parts.map((part, index) => {
                if (part.type === "text") {
                  return (
                    <p key={index} className="whitespace-pre-wrap">
                      {part.text}
                    </p>
                  );
                }
                return isTool(part) ? <ToolCall key={index} part={part} /> : null;
              })}
            </div>
          ))}

          {status === "submitted" && <p className="text-stone-500">Thinking…</p>}
          {error && (
            <p role="alert" className="text-sm text-red-700">
              {errorText(error)}.{" "}
              <button type="button" className="underline" onClick={() => regenerate()}>
                Try again
              </button>
            </p>
          )}
          {awaitingYes && (
            <button type="button" className="button" onClick={() => send("Yes, place the order")}>
              Yes, place the order
            </button>
          )}
          <div ref={end} />
        </div>

        <form onSubmit={submit} className="mt-3 flex gap-2">
          <input
            className="field mt-0 min-w-0 flex-1"
            aria-label="Message Genie"
            placeholder="Tell Genie what you want"
            value={draft}
            maxLength={2000}
            onChange={(event) => setDraft(event.target.value)}
          />
          {busy ? (
            <button key="stop" type="button" className="button-secondary" onClick={() => stop()}>
              Stop
            </button>
          ) : (
            <button key="send" className="button">Send</button>
          )}
        </form>
      </section>
      <CartPanel version={finishedCalls} />
    </div>
  );
}
