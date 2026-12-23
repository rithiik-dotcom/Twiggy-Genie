"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { isDevanagari } from "@/domain/language";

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

const PROBLEMS: Record<string, string> = {
  "not-allowed": "Allow the microphone in your browser to speak to Genie",
  "service-not-allowed": "Allow the microphone in your browser to speak to Genie",
  "audio-capture": "No microphone was found",
  "no-speech": "Genie did not hear anything. Try again",
  network: "Voice needs an internet connection. Try again, or type instead",
};

function findRecognition() {
  const browser = window as unknown as Record<
    "SpeechRecognition" | "webkitSpeechRecognition",
    (new () => Recognition) | undefined
  >;
  return browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
}

const neverChanges = () => () => {};

/** Listens for one sentence at a time and passes it on when it is complete. */
export function useListening(onSentence: (text: string) => void) {
  const supported = useSyncExternalStore(
    neverChanges,
    () => findRecognition() !== undefined,
    () => false,
  );
  const active = useRef<Recognition | null>(null);
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState("");
  const [problem, setProblem] = useState("");

  useEffect(() => () => active.current?.abort(), []);

  function cancel() {
    active.current?.abort();
    active.current = null;
    setListening(false);
    setHeard("");
  }

  function start(language: VoiceLanguage) {
    const Recognizer = findRecognition();
    if (!Recognizer) return;
    cancel();
    const recognition = new Recognizer();
    recognition.lang = language;
    recognition.interimResults = true;

    let sentence = "";
    // A cancelled recognition can still send events, which must not count.
    const isCurrent = () => active.current === recognition;
    recognition.onresult = ({ results }) => {
      if (!isCurrent()) return;
      const parts = Array.from(results);
      const text = parts.map((part) => part[0].transcript).join("");
      setHeard(text);
      if (parts.every((part) => part.isFinal)) sentence = text.trim();
    };
    recognition.onerror = ({ error }) => {
      if (!isCurrent()) return;
      setProblem(PROBLEMS[error] ?? "Voice did not work. Try again");
    };
    recognition.onend = () => {
      if (!isCurrent()) return;
      cancel();
      if (sentence) onSentence(sentence);
    };

    active.current = recognition;
    setProblem("");
    setListening(true);
    recognition.start();
  }

  return { supported, listening, heard, problem, start, cancel };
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
