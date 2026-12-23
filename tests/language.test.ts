import { expect, test } from "vitest";
import { hindiIntents, intents } from "../evals/grade";
import { detectLanguage, NO_BUTTON, replyLanguage, YES_BUTTON } from "@/domain/language";

test("all sample requests are English, and ours are what they say they are", () => {
  for (const { text } of intents) expect(detectLanguage(text), text).toBe("english");
  for (const { text, language = "english", before } of hindiIntents) {
    expect(detectLanguage(text), text).toBe(language);
    if (before) {
      expect(detectLanguage(before.text), before.text).toBe(before.language ?? "english");
    }
  }
});

test.each([
  ["hi", "english"],
  ["yes", "english"],
  ["make it two", "english"],
  ["cancel the order", "english"],
  ["Order one meetha dish for me", "english"],
  ["where is my order", "english"],
  ["swap the paneer for something less spicy", "english"],
  ["order cancel karo", "hinglish"],
  ["Haan, order kar do.", "hinglish"],
  ["mera order kahan hai", "hinglish"],
  ["Mujhe kuch meetha chahiye", "hinglish"],
  ["please ek paneer tikka bhej do", "hinglish"],
  ["हाँ", "hindi"],
  ["paneer tikka", null],
  ["2", null],
  ["ok", null],
  [YES_BUTTON, null],
  [NO_BUTTON, null],
])("%j is %s", (text, expected) => {
  expect(detectLanguage(text)).toBe(expected);
});

test("a message without a language keeps the one before it", () => {
  expect(replyLanguage(["kuch teekha chahiye", YES_BUTTON])).toBe("hinglish");
  expect(replyLanguage(["kuch teekha chahiye", "yes"])).toBe("english");
  expect(replyLanguage(["show me dosas", "paneer tikka"])).toBe("english");
  expect(replyLanguage(["2"])).toBe("english");
});
