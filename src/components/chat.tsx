"use client";

import type { UIMessage } from "ai";
import { ArrowUp, Languages, Mic, RotateCcw, Square, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { NO_BUTTON, YES_BUTTON } from "@/domain/language";
import type { Suggestion } from "@/server/suggestions";
import { DishArt } from "./art/dish-art";
import { useConversation } from "./conversation";
import { MessageCards } from "./message-cards";
import { isTool, ToolTrace, toolResult } from "./tool-trace";
import {
  speak,
  useVoice,
  VOICE_LANGUAGES,
  type VoiceLanguage,
  type VoiceState,
} from "./voice";

const PLACEHOLDERS: Record<VoiceState, string> = {
  off: "Tell Genie what you want",
  listening: "Listening…",
  recording: "Say what you want, then press Done",
  writing: "Writing down what you said…",
};

/** API errors arrive as JSON text. Stream errors are already plain. */
function errorText({ message }: Error) {
  try {
    return JSON.parse(message).error.message as string;
  } catch {
    return message || "Genie could not answer. Please try again";
  }
}

function Message({ message, finished }: { message: UIMessage; finished: boolean }) {
  if (message.role === "user") {
    return (
      <div className="ml-auto w-fit max-w-[85%] animate-rise rounded-2xl rounded-br-md bg-ink px-4 pt-2.5 pb-2 text-white">
        {message.parts.map((part, i) =>
          part.type === "text" ? <p key={i} className="whitespace-pre-wrap">{part.text}</p> : null,
        )}
      </div>
    );
  }
  const calls = message.parts.filter(isTool);
  const reply = message.parts.map((part) => (part.type === "text" ? part.text : "")).join("");
  return (
    <div className="space-y-3">
      {calls.length > 0 && (
        <div>
          {calls.map((part) => (
            <ToolTrace key={part.toolCallId} part={part} />
          ))}
        </div>
      )}
      {message.parts.map((part, i) =>
        part.type === "text" && part.text.trim() ? (
          <p key={i} className="max-w-[36rem] leading-relaxed whitespace-pre-wrap">{part.text}</p>
        ) : null,
      )}
      {finished && <MessageCards calls={calls} reply={reply} />}
    </div>
  );
}

function Welcome({
  greeting,
  goodFor,
  suggestions,
  onPick,
}: {
  greeting: string;
  goodFor: string;
  suggestions: Suggestion[];
  onPick: (ask: string) => void;
}) {
  return (
    <div className="flex min-h-full flex-col justify-center py-6">
      <h1 className="text-3xl leading-tight sm:text-4xl">
        {greeting}.
        <br />
        What would you like to eat?
      </h1>
      <p className="mt-3 max-w-lg text-muted">
        Say it your way, in English, Hindi or Hinglish. Genie shows you the bill
        and waits for your yes before it orders.
      </p>
      {suggestions.length > 0 && <h2 className="mt-7 text-xl">{goodFor}</h2>}
      <div className="mt-3 grid grid-cols-2 gap-3 xl:grid-cols-4">
        {suggestions.map(({ dish, title, ask }) => (
          <button
            key={ask}
            type="button"
            onClick={() => onPick(ask)}
            className="card group flex flex-col overflow-hidden text-left transition-colors hover:border-ink/50"
          >
            <DishArt name={dish} className="h-24 w-full sm:h-32" />
            <span className="px-3 pt-3 pb-2.5 text-base leading-snug font-semibold">{title}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function Chat({
  greeting,
  goodFor,
  suggestions,
  ask,
}: {
  greeting: string;
  goodFor: string;
  suggestions: Suggestion[];
  /** Text to start the box with, such as what was typed on the home page. */
  ask: string;
}) {
  const { messages, status, busy, error, send, stop, clear, regenerate } = useConversation();
  const [draft, setDraft] = useState(ask);
  const [language, setLanguage] = useState<VoiceLanguage>("en-IN");
  const voice = useVoice((text) => send(text, true));
  const speaking = voice.state !== "off";
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (messages.length > 0) end.current?.scrollIntoView({ block: "end" });
  }, [messages, status]);

  // Offer a one-tap yes while the last reply ends on an unanswered preview.
  const lastMessage = messages.at(-1);
  const lastCall =
    lastMessage?.role === "assistant" ? lastMessage.parts.findLast(isTool) : undefined;
  const lastResult = lastCall && toolResult(lastCall);
  const needsSecondYes = lastResult?.error?.code === "second_confirmation_required";
  const awaitingYes =
    !busy &&
    ((lastCall?.toolName === "preview_order" && lastResult && !lastResult.error) ||
      needsSecondYes);
  const lastPart = lastMessage?.parts.at(-1);
  const waiting =
    busy && !(lastMessage?.role === "assistant" && lastPart?.type === "text");

  function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || !draft.trim()) return;
    voice.cancel();
    send(draft);
    setDraft("");
  }

  function listen() {
    if (speaking) return voice.cancel();
    // iPhones only allow sound that starts from a tap, so start it here.
    speak("");
    voice.start(language);
  }

  return (
    <section className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto" aria-live="polite">
        <div className="mx-auto h-full max-w-3xl px-4">
          {messages.length === 0 && (
            <Welcome greeting={greeting} goodFor={goodFor} suggestions={suggestions} onPick={(text) => send(text)} />
          )}
          {messages.length > 0 && (
            <div className="space-y-6 py-5">
              <h1 className="sr-only">Chat with Genie</h1>
              {messages.map((message) => (
                <Message key={message.id} message={message} finished={!busy || message !== lastMessage} />
              ))}
              {waiting && (
                <p className="flex items-center gap-1.5" role="status">
                  <span className="sr-only">Genie is thinking</span>
                  {[0, 1, 2].map((i) => (
                    <span key={i} className="size-2.5 animate-dot rounded-full bg-turmeric" style={{ animationDelay: `${i * 0.15}s` }} />
                  ))}
                </p>
              )}
              {error && (
                <div role="alert" className="flex flex-wrap items-center justify-between gap-x-4 rounded-2xl bg-chilli-soft px-4 py-2">
                  <p className="pt-1">{errorText(error)}.</p>
                  <div className="flex gap-5">
                    <button type="button" className="button-quiet" onClick={() => void regenerate()}>
                      <RotateCcw className="size-4" aria-hidden="true" /> Try again
                    </button>
                    {/* Menus and checkout need no model, so there is always a way to order. */}
                    <Link href="/restaurants" className="button-quiet">
                      Order from the menus
                    </Link>
                  </div>
                </div>
              )}
              {awaitingYes && (
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="button" onClick={() => send(YES_BUTTON)}>
                    {needsSecondYes ? "Yes, I am sure" : YES_BUTTON}
                  </button>
                  <button type="button" className="button-secondary" onClick={() => send(NO_BUTTON)}>
                    Not yet
                  </button>
                </div>
              )}
              <div ref={end} />
            </div>
          )}
        </div>
      </div>

      <div className="mx-auto w-full max-w-3xl shrink-0 px-4 pt-2 pb-3">
        <form
          onSubmit={submit}
          className="flex items-center gap-1.5 rounded-2xl border border-[#cfc4be] bg-white p-1.5 shadow-card focus-within:border-ink"
        >
          <input
            id="message"
            className="h-11 min-w-0 flex-1 bg-transparent px-3 pt-1 text-[17px] placeholder:text-muted focus:outline-none"
            aria-label="Message Genie"
            placeholder={PLACEHOLDERS[voice.state]}
            value={speaking ? voice.heard : draft}
            readOnly={speaking}
            maxLength={2000}
            autoComplete="off"
            onChange={(event) => setDraft(event.target.value)}
          />
          {voice.supported && !busy && (
            <button
              type="button"
              onClick={listen}
              aria-label={speaking ? "Cancel" : "Speak"}
              className={`grid size-11 shrink-0 place-items-center rounded-xl ${speaking ? "bg-chilli-soft text-chilli" : "hover:bg-surface"}`}
            >
              {speaking ? <X className="size-5" /> : <Mic className="size-5" />}
            </button>
          )}
          {busy ? (
            <button key="stop" type="button" onClick={stop} aria-label="Stop" className="grid size-11 shrink-0 place-items-center rounded-xl bg-ink text-white">
              <Square className="size-4 fill-current" />
            </button>
          ) : voice.state === "recording" ? (
            <button key="done" type="button" className="button" onClick={voice.finish}>
              Done
            </button>
          ) : (
            <button
              key="send"
              disabled={speaking || !draft.trim()}
              aria-label="Send"
              className="grid size-11 shrink-0 place-items-center rounded-xl bg-chilli text-white transition-colors hover:bg-chilli-dark disabled:bg-line disabled:text-muted"
            >
              <ArrowUp className="size-5" />
            </button>
          )}
        </form>
        <div className="mt-1 flex min-h-9 flex-wrap items-center justify-between gap-x-4 text-base text-muted">
          {voice.supported && (
            <label className="flex items-center gap-1.5">
              <Languages className="size-4" aria-hidden="true" />
              <span className="sr-only sm:not-sr-only">I speak</span>
              <select
                className="rounded-md bg-transparent py-1.5 font-semibold text-ink"
                value={language}
                onChange={(event) => {
                  voice.cancel();
                  setLanguage(event.target.value as VoiceLanguage);
                }}
              >
                {Object.entries(VOICE_LANGUAGES).map(([code, name]) => (
                  <option key={code} value={code}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {messages.length > 0 && (
            <button type="button" className="ml-auto min-h-9 font-semibold hover:text-ink hover:underline" onClick={clear}>
              New chat
            </button>
          )}
          {voice.problem && (
            <p role="alert" className="w-full text-chilli">
              {voice.problem}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
