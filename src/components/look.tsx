"use client";

import { Check, Moon, Palette, Smartphone, Sun } from "lucide-react";
import { useId, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import {
  type Colour,
  COLOURS,
  DARK_BAR,
  DEFAULT_LOOK,
  LIGHT_BARS,
  LOOK_COOKIE,
  type Look,
  lookFromText,
  lookToText,
  type Mode,
} from "@/domain/look";
import { Dialog } from "./dialog";

const ONE_YEAR_S = 365 * 24 * 60 * 60;

const MODE_OPTIONS: { mode: Mode; label: string; Icon: typeof Sun }[] = [
  { mode: "light", label: "Light", Icon: Sun },
  { mode: "dark", label: "Dark", Icon: Moon },
  { mode: "device", label: "Same as device", Icon: Smartphone },
];

const COLOUR_NAMES: Record<Colour, string> = {
  turmeric: "Turmeric",
  mint: "Mint",
  rose: "Rose",
  jamun: "Jamun",
  blueberry: "Blueberry",
};

/** The page itself holds the look, so every picker on it agrees. */
const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
function currentLook() {
  const { mode, colour } = document.documentElement.dataset;
  return `${mode}.${colour}`;
}
const useLook = () =>
  lookFromText(useSyncExternalStore(subscribe, currentLook, () => lookToText(DEFAULT_LOOK)));

function apply(look: Look) {
  Object.assign(document.documentElement.dataset, look);
  const dark =
    look.mode === "dark" ||
    (look.mode === "device" && matchMedia("(prefers-color-scheme: dark)").matches);
  for (const bar of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    bar.content = dark ? DARK_BAR : LIGHT_BARS[look.colour];
  }
  const secure = location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${LOOK_COOKIE}=${lookToText(look)}; Path=/; Max-Age=${ONE_YEAR_S}; SameSite=Lax${secure}`;
  listeners.forEach((listener) => listener());
}

/** The new colours spread over the page from the button that was pressed. */
function change(look: Look, from: Element) {
  const root = document.documentElement;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (still || !("startViewTransition" in document)) return apply(look);
  const { left, top, width, height } = from.getBoundingClientRect();
  root.style.setProperty("--spread-x", `${left + width / 2}px`);
  root.style.setProperty("--spread-y", `${top + height / 2}px`);
  root.dataset.spreading = "";
  const spread = document.startViewTransition(() => flushSync(() => apply(look)));
  // A second tap skips the first spread. That is no error.
  spread.ready.catch(() => undefined);
  spread.finished.finally(() => delete root.dataset.spreading);
}

export function LookPicker() {
  const look = useLook();
  // A page can show this in its profile and in the header at the same time.
  const group = useId();
  return (
    <div className="space-y-5">
      <fieldset>
        <legend className="font-semibold">Light or dark</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {MODE_OPTIONS.map(({ mode, label, Icon }) => (
            <label key={mode} className="choice relative">
              <input
                type="radio"
                name={`${group}-mode`}
                checked={look.mode === mode}
                onChange={({ target }) => change({ ...look, mode }, target.parentElement ?? target)}
                className="sr-only"
              />
              <Icon className="-mt-0.5 size-4" aria-hidden="true" /> {label}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="font-semibold">App colour</legend>
        <div className="mt-2 grid grid-cols-5 gap-1">
          {COLOURS.map((colour) => (
            <label
              key={colour}
              className="group relative flex cursor-pointer flex-col items-center gap-1.5 rounded-xl py-2 text-sm font-medium transition-transform select-none hover:bg-surface has-focus-visible:outline-2 has-focus-visible:outline-ink active:scale-95"
            >
              <input
                type="radio"
                name={`${group}-colour`}
                checked={look.colour === colour}
                onChange={({ target }) => change({ ...look, colour }, target.parentElement ?? target)}
                className="sr-only"
              />
              {/* The top is the header colour, the bottom is the button colour. */}
              <span
                data-colour={colour}
                className="grid size-12 place-items-center rounded-full bg-[linear-gradient(var(--brand)_50%,var(--action)_50%)] ring-2 ring-line ring-offset-2 ring-offset-paper transition-shadow group-has-checked:ring-ink"
              >
                <span className="hidden size-6 animate-pop place-items-center rounded-full bg-white text-[#2b1613] group-has-checked:grid">
                  <Check className="size-4" strokeWidth={3} aria-hidden="true" />
                </span>
              </span>
              {COLOUR_NAMES[colour]}
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}

export function LookButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Dark mode and colours"
        title="Dark mode and colours"
        className="grid size-11 shrink-0 place-items-center rounded-xl hover:bg-ink/8"
      >
        <Palette className="size-5" aria-hidden="true" />
      </button>
      {open && (
        <Dialog title="Dark mode and colours" onClose={() => setOpen(false)}>
          <LookPicker />
          <p className="mt-5 text-base text-muted">Saved on this device.</p>
        </Dialog>
      )}
    </>
  );
}
