"use client";

import type { UIMessage } from "ai";
import { ArrowUp, Bike, ChefHat, House, Languages, Mic, RotateCcw, Square, ThumbsUp, X } from "lucide-react";
import Link from "next/link";
import { Fragment, useEffect, useRef, useState, type FormEvent } from "react";
import { NO_BUTTON, YES_BUTTON, YES_SCHEDULE_BUTTON } from "@/domain/language";
import type { Suggestion } from "@/server/suggestions";
import { DishArt } from "./art/dish-art";
import { Genie, type Hat } from "./art/genie";
import { type Celebration, FestivalBanner } from "./festival-banner";
import { useConversation, type News } from "./conversation";
import { MessageCards } from "./message-cards";
import { nth, Words } from "./motion/text";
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

function Message({ message, finished, last }: { message: UIMessage; finished: boolean; last: boolean }) {
  if (message.role === "user") {
    return (
      <div className="ml-auto w-fit max-w-[85%] from-right rounded-2xl rounded-br-md bg-night px-4 pt-2.5 pb-2 text-white">
        {message.parts.map((part, i) =>
          part.type === "text" ? <p key={i} className="whitespace-pre-wrap">{part.text}</p> : null,
        )}
      </div>
    );
  }
  const calls = message.parts.filter(isTool);
  const reply = message.parts.map((part) => (part.type === "text" ? part.text : "")).join("");
  return (
    <div className="flex items-start gap-3">
      <Genie mood={!finished ? "cook" : last ? "idle" : "still"} className="-mt-1 w-10 shrink-0 max-sm:hidden" />
      <div className="min-w-0 flex-1 space-y-3">
        {calls.length > 0 && (
          <div>
            {calls.map((part) => (
              <ToolTrace key={part.toolCallId} part={part} />
            ))}
          </div>
        )}
        {message.parts.map((part, i) =>
          part.type === "text" && part.text.trim() ? (
            <p key={i} className="from-left max-w-[36rem] leading-relaxed whitespace-pre-wrap">{part.text}</p>
          ) : null,
        )}
        {finished && <MessageCards calls={calls} reply={reply} />}
      </div>
    </div>
  );
}

const NEWS_ICONS = {
  ACCEPTED: ThumbsUp,
  PREPARING: ChefHat,
  OUT_FOR_DELIVERY: Bike,
  DELIVERED: House,
};

function OrderNews({ status, text }: News) {
  const Icon = NEWS_ICONS[status as keyof typeof NEWS_ICONS];
  return (
    <p className="from-left flex w-fit items-center gap-3 rounded-2xl bg-leaf-soft px-4 pt-2.5 pb-2 text-base text-leaf sm:ml-13">
      <Icon className="size-5 shrink-0" aria-hidden="true" />
      <span className="font-semibold">{text}</span>
    </p>
  );
}

function Welcome({
  greeting,
  goodFor,
  suggestions,
  celebration,
  hat,
  onPick,
}: {
  greeting: string;
  goodFor: string;
  suggestions: Suggestion[];
  celebration: Celebration;
  hat?: Hat;
  onPick: (ask: string) => void;
}) {
  return (
    <div className="flex min-h-full flex-col justify-center py-6">
      <FestivalBanner celebration={celebration} onPick={onPick} className="mb-6" />
      <div className="flex items-end gap-4 sm:gap-6">
        <Genie mood="wave" hat={hat} className="deal-in w-24 shrink-0 sm:w-36" />
        <h1 className="pb-2 text-3xl leading-tight sm:text-4xl">
          <Words text={`${greeting}.`} start={2} />
          <br />
          <Words text="What would you like to eat?" start={5} />
        </h1>
      </div>
      <p className="rise-in mt-4 max-w-lg text-muted" style={nth(8)}>
        Say it your way, in English, Hindi or Hinglish. Genie shows you the bill
        and waits for your yes before it orders.
      </p>
      {suggestions.length > 0 && <h2 className="rise-in mt-6 text-xl" style={nth(9)}>{goodFor}</h2>}
      <div className="mt-3 grid grid-cols-2 gap-3 xl:grid-cols-4">
        {suggestions.map(({ dish, title, ask }, i) => (
          <button
            key={ask}
            type="button"
            onClick={() => onPick(ask)}
            style={nth(i * 1.5 + 8)}
            className="card deal-in group flex flex-col overflow-hidden text-left transition-[border-color,box-shadow] hover:border-ink/50 hover:shadow-card"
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
  celebration,
  hat,
  ask,
}: {
  greeting: string;
  goodFor: string;
  suggestions: Suggestion[];
  /** The festival or season of today. */
  celebration: Celebration;
  hat?: Hat;
  /** Text to start the box with, such as what was typed on the home page. */
  ask: string;
}) {
  const { messages, news, status, busy, error, send, stop, clear, regenerate } = useConversation();
  const [draft, setDraft] = useState(ask);
  const [language, setLanguage] = useState<VoiceLanguage>("en-IN");
  const voice = useVoice((text) => send(text, true));
  const speaking = voice.state !== "off";
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (messages.length > 0) end.current?.scrollIntoView({ block: "end" });
  }, [messages, news, status]);

  // Offer a one-tap yes while the last reply ends on an unanswered preview.
  const lastMessage = messages.at(-1);
  const lastCall =
    lastMessage?.role === "assistant" ? lastMessage.parts.findLast(isTool) : undefined;
  const lastResult = lastCall && toolResult(lastCall);
  const needsSecondYes = lastResult?.error?.code === "second_confirmation_required";
  const isPlan = lastCall?.toolName === "preview_schedule";
  const awaitingYes =
    !busy &&
    (((lastCall?.toolName === "preview_order" || isPlan) && lastResult && !lastResult.error) ||
      needsSecondYes);
  const yes = isPlan ? YES_SCHEDULE_BUTTON : YES_BUTTON;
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
            <Welcome greeting={greeting} goodFor={goodFor} suggestions={suggestions} celebration={celebration} hat={hat} onPick={(text) => send(text)} />
          )}
          {messages.length > 0 && (
            <div className="space-y-6 py-5">
              <h1 className="sr-only">Chat with Genie</h1>
              {messages.map((message) => (
                <Fragment key={message.id}>
                  <Message message={message} finished={!busy || message !== lastMessage} last={message === lastMessage} />
                  {news.filter(({ after }) => after === message.id).map((item) => (
                    <OrderNews key={`${item.orderId}-${item.status}`} {...item} />
                  ))}
                </Fragment>
              ))}
              {waiting && (
                <p className="from-left flex items-center gap-1.5" role="status">
                  <span className="sr-only">Genie is thinking</span>
                  {/* The reply brings its own Genie once it has started. */}
                  {lastMessage?.role !== "assistant" && <Genie mood="cook" className="mr-2 w-16" />}
                  {[0, 1, 2].map((i) => (
                    <span key={i} className="size-2.5 animate-dot rounded-full bg-accent" style={{ animationDelay: `${i * 0.15}s` }} />
                  ))}
                </p>
              )}
              {error && (
                <div role="alert" className="rise-in flex items-center gap-4 rounded-2xl bg-chilli-soft p-4">
                  <Genie mood="lost" className="w-16 shrink-0" />
                  <div>
                    <p className="font-medium">{errorText(error)}.</p>
                    <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-2">
                      {/* Menus and checkout need no model, so there is always a way to order. */}
                      <Link href="/restaurants" className="button">
                        Order from the menus
                      </Link>
                      <button type="button" className="button-quiet" onClick={() => void regenerate()}>
                        <RotateCcw className="size-4" aria-hidden="true" /> Try again
                      </button>
                    </div>
                  </div>
                </div>
              )}
              {awaitingYes && (
                <div className="flex flex-wrap gap-2 sm:pl-13">
                  <button type="button" className="button deal-in" onClick={() => send(yes)}>
                    {needsSecondYes ? "Yes, I am sure" : yes}
                  </button>
                  <button type="button" className="button-secondary deal-in" style={nth(1)} onClick={() => send(NO_BUTTON)}>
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
        {speaking && (
          <div className="mb-2 flex animate-rise items-center gap-4" aria-hidden="true">
            <Genie mood="listen" className="w-14" />
            <span className="flex h-9 flex-1 items-center gap-1.5">
              {Array.from({ length: 22 }, (_, i) => (
                <span key={i} className="wave-bar h-full w-1.5 rounded-full bg-action" style={nth((i * 7) % 11)} />
              ))}
            </span>
          </div>
        )}
        <form
          onSubmit={submit}
          className="flex items-center gap-1.5 rounded-2xl border border-edge bg-paper p-1.5 shadow-card focus-within:border-ink"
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
            <button key="stop" type="button" onClick={stop} aria-label="Stop" className="grid size-11 shrink-0 place-items-center rounded-xl bg-night text-white">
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
              className="group grid size-11 shrink-0 place-items-center rounded-xl bg-action text-white transition-[background-color,scale] hover:bg-action-dark enabled:active:scale-90 disabled:bg-line disabled:text-muted"
            >
              <ArrowUp className="size-5 transition-transform group-enabled:group-hover:-translate-y-0.5" />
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
