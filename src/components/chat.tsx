"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type DynamicToolUIPart } from "ai";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { YES_BUTTON } from "@/domain/language";
import { CartPanel } from "./cart-panel";
import { ToolCall, toolData } from "./tool-call";
import {
  speak,
  stopSpeaking,
  useVoice,
  VOICE_LANGUAGES,
  type VoiceLanguage,
  type VoiceState,
} from "./voice";

const EXAMPLES = [
  "Something spicy under ₹300 in 30 minutes",
  "Mujhe kuch meetha chahiye",
  "Chicken biryani for two",
];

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

const isTool = (part: { type: string }): part is DynamicToolUIPart =>
  part.type === "dynamic-tool";

export function Chat() {
  /** Only a spoken message gets a spoken reply. */
  const spoken = useRef(false);
  const { messages, sendMessage, regenerate, status, stop, error } = useChat({
    transport: new DefaultChatTransport({ api: "/api/chat" }),
    onFinish: ({ message, isAbort, isError }) => {
      if (!spoken.current || isAbort || isError) return;
      const reply = message.parts
        .map((part) => (part.type === "text" ? part.text : ""))
        .join(" ");
      if (reply.trim()) speak(reply);
    },
  });
  const [language, setLanguage] = useState<VoiceLanguage>("en-IN");
  const voice = useVoice((text) => send(text, true));
  const speaking = voice.state !== "off";
  const [draft, setDraft] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const busy = status === "submitted" || status === "streaming";

  useEffect(() => stopSpeaking, []);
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

  function send(text: string, bySpeech = false) {
    if (busy || !text.trim()) return;
    voice.cancel();
    if (!bySpeech) stopSpeaking();
    spoken.current = bySpeech;
    void sendMessage({ text: text.trim() });
    setDraft("");
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    send(draft);
  }

  function listen() {
    if (speaking) return voice.cancel();
    // iPhones only allow sound that starts from a tap, so start it here.
    speak("");
    voice.start(language);
  }

  function stopAnswer() {
    spoken.current = false;
    stopSpeaking();
    void stop();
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
            <button type="button" className="button" onClick={() => send(YES_BUTTON)}>
              {YES_BUTTON}
            </button>
          )}
          <div ref={end} />
        </div>

        <form onSubmit={submit} className="mt-3 flex gap-2">
          <input
            className="field mt-0 min-w-0 flex-1"
            aria-label="Message Genie"
            placeholder={PLACEHOLDERS[voice.state]}
            value={speaking ? voice.heard : draft}
            readOnly={speaking}
            maxLength={2000}
            onChange={(event) => setDraft(event.target.value)}
          />
          {voice.supported && !busy && (
            <button
              type="button"
              className="button-secondary"
              onClick={listen}
            >
              {speaking ? "Cancel" : "Speak"}
            </button>
          )}
          {busy ? (
            <button key="stop" type="button" className="button-secondary" onClick={stopAnswer}>
              Stop
            </button>
          ) : voice.state === "recording" ? (
            <button key="done" type="button" className="button" onClick={voice.finish}>
              Done
            </button>
          ) : (
            <button key="send" className="button" disabled={speaking}>Send</button>
          )}
        </form>
        {voice.supported && (
          <div className="mt-2 flex flex-wrap items-center gap-x-3 text-sm text-stone-600">
            <label>
              I speak{" "}
              <select
                className="underline"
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
            {voice.problem && (
              <p role="alert" className="text-red-700">
                {voice.problem}
              </p>
            )}
          </div>
        )}
      </section>
      <CartPanel version={finishedCalls} />
    </div>
  );
}
