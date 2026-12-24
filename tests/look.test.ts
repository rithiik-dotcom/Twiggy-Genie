import { expect, test } from "vitest";
import { COLOURS, DEFAULT_LOOK, lookFromText, lookToText, MODES } from "@/domain/look";

test("every look survives the cookie", () => {
  for (const mode of MODES) {
    for (const colour of COLOURS) {
      expect(lookFromText(lookToText({ mode, colour }))).toEqual({ mode, colour });
    }
  }
});

test("a missing or changed cookie gives the usual look", () => {
  for (const text of [undefined, "", "x", "\"><script>.toString", "constructor.__proto__"]) {
    expect(lookFromText(text)).toEqual(DEFAULT_LOOK);
  }
  expect(lookFromText("dark.pink")).toEqual({ mode: "dark", colour: "turmeric" });
  expect(lookFromText("sepia.mint")).toEqual({ mode: "light", colour: "mint" });
});
