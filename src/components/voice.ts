"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { isDevanagari } from "@/domain/language";
import { canRecord, startRecording, type Recording } from "./recorder";

/** The part of the browser's speech recognition that we use. */
type Recognition = {
  lang: string;
  interimResults: boolean;
  start(): void;
  abort(): void;
  onresult:
    | ((event: {
        results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
      }) => void)
    | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
};

/** Hindi also understands Hinglish, and writes it in Devanagari. */
export const VOICE_LANGUAGES = { "en-IN": "English", "hi-IN": "Hindi / Hinglish" };
export type VoiceLanguage = keyof typeof VOICE_LANGUAGES;

/**
 * - listening: the browser turns speech into text by itself
 * - recording: it cannot, so we record until the user presses Done
 * - writing: the server is turning the recording into text
 */
export type VoiceState = "off" | "listening" | "recording" | "writing";

const MAX_RECORDING_MS = 20_000;
const HEARD_NOTHING = "Genie did not hear anything. Try again";
const NO_PERMISSION = "Allow the microphone in your browser to speak to Genie";
const FAILED = "Voice did not work. Try again, or type instead";
const PROBLEMS: Record<string, string> = {
  "not-allowed": NO_PERMISSION,
  "audio-capture": "No microphone was found",
  "no-speech": HEARD_NOTHING,
};
/**
 * Some browsers, such as Brave, offer speech recognition but have no service
 * behind it. They report these errors even when the connection is fine.
 */
const NO_SPEECH_SERVICE = ["network", "service-not-allowed", "language-not-supported"];

function findRecognition() {
  const browser = window as unknown as Record<
    "SpeechRecognition" | "webkitSpeechRecognition",
    (new () => Recognition) | undefined
  >;
  return browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
}

async function writeDown(recording: Blob): Promise<{ text?: string; problem?: string }> {
  try {
    const response = await fetch("/api/transcribe", {
      method: "POST",
      headers: { "Content-Type": "audio/wav" },
      body: recording,
    });
    const data = await response.json();
    if (!response.ok) return { problem: data.error?.message ?? FAILED };
    return data.text ? { text: data.text } : { problem: HEARD_NOTHING };
  } catch {
    return { problem: "Could not reach Twiggy. Check your connection and try again" };
  }
}

const neverChanges = () => () => {};

/** Listens for one sentence at a time and passes it on when it is complete. */
export function useVoice(onSentence: (text: string) => void) {
  const supported = useSyncExternalStore(
    neverChanges,
    () => findRecognition() !== undefined || canRecord(),
    () => false,
  );
  /** Stops the current attempt. Events from older attempts are ignored. */
  const attempt = useRef<{ stop: () => void } | null>(null);
  const recording = useRef<Recording | null>(null);
  const browserCannot = useRef(false);
  const [state, setState] = useState<VoiceState>("off");
  const [heard, setHeard] = useState("");
  const [problem, setProblem] = useState("");

  useEffect(() => () => attempt.current?.stop(), []);

  function begin(stop: () => void) {
    attempt.current?.stop();
    const mine = { stop };
    attempt.current = mine;
    setProblem("");
    setHeard("");
    return () => attempt.current === mine;
  }

  function end(message = "") {
    const { current } = attempt;
    attempt.current = null;
    recording.current = null;
    current?.stop();
    setState("off");
    setHeard("");
    setProblem(message);
  }

  function listen(Recognizer: new () => Recognition, language: VoiceLanguage) {
    const recognition = new Recognizer();
    const isCurrent = begin(() => recognition.abort());
    recognition.lang = language;
    recognition.interimResults = true;

    let sentence = "";
    recognition.onresult = ({ results }) => {
      if (!isCurrent()) return;
      const parts = Array.from(results);
      const text = parts.map((part) => part[0].transcript).join("");
      setHeard(text);
      if (parts.every((part) => part.isFinal)) sentence = text.trim();
    };
    recognition.onerror = ({ error }) => {
      if (!isCurrent()) return;
      if (NO_SPEECH_SERVICE.includes(error) && canRecord()) {
        browserCannot.current = true;
        void record();
      } else {
        end(PROBLEMS[error] ?? FAILED);
      }
    };
    recognition.onend = () => {
      if (!isCurrent()) return;
      end();
      if (sentence) onSentence(sentence);
    };
    setState("listening");
    recognition.start();
  }

  async function record() {
    let timer: ReturnType<typeof setTimeout> | undefined = undefined;
    let started: Recording | undefined;
    const isCurrent = begin(() => {
      clearTimeout(timer);
      started?.cancel();
    });
    try {
      started = await startRecording();
    } catch (error) {
      const denied = (error as Error).name === "NotAllowedError";
      if (isCurrent()) end(denied ? NO_PERMISSION : PROBLEMS["audio-capture"]);
      return;
    }
    // Cancelled while the browser was asking for permission.
    if (!isCurrent()) return started.cancel();
    recording.current = started;
    timer = setTimeout(() => void finish(), MAX_RECORDING_MS);
    setState("recording");
  }

  /** The user pressed Done. */
  async function finish() {
    const current = recording.current;
    if (!current) return;
    const isCurrent = begin(() => {});
    recording.current = null;
    setState("writing");
    const wav = await current.finish().catch(() => null);
    if (!isCurrent()) return;
    if (!wav) return end(HEARD_NOTHING);
    const { text, problem: failed } = await writeDown(wav);
    if (!isCurrent()) return;
    end(failed);
    if (text) onSentence(text);
  }

  function start(language: VoiceLanguage) {
    const Recognizer = browserCannot.current ? undefined : findRecognition();
    if (Recognizer) listen(Recognizer, language);
    else void record();
  }

  return { supported, state, heard, problem, start, finish, cancel: () => end() };
}

/** Reads a reply aloud. An empty text only unlocks sound, for iPhones. */
export function speak(text: string) {
  if (!("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = isDevanagari(text) ? "hi-IN" : "en-IN";
  window.speechSynthesis.speak(utterance);
}

export function stopSpeaking() {
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
}
