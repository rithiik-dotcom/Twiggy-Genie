import type { CSSProperties } from "react";

/** The place in a row of things that arrive one after another. */
export const nth = (i: number) => ({ "--i": i }) as CSSProperties;
/** The second at which a step of a scene starts. */
export const at = (seconds: number) => ({ "--at": seconds }) as CSSProperties;

/** Words that come up one by one. They stay normal text for screen readers. */
export function Words({ text, start = 0 }: { text: string; start?: number }) {
  return text.split(" ").map((word, i) => (
    <span key={i}>
      {i > 0 && " "}
      <span className="word-in" style={nth(start + i)}>
        {word}
      </span>
    </span>
  ));
}

/** A number whose changed digits drop in. */
export function Digits({ text }: { text: string }) {
  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {[...text].map((digit, i) => (
          <span key={`${text.length - i}${digit}`} className="digit-in" style={nth(i)}>
            {digit}
          </span>
        ))}
      </span>
    </>
  );
}
