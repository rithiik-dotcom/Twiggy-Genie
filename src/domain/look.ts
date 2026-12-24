/** How the app looks on one device: light or dark, and in which colour. */
export const MODES = ["light", "dark", "device"] as const;
export const COLOURS = ["turmeric", "mint", "rose", "jamun", "blueberry"] as const;

export type Mode = (typeof MODES)[number];
export type Colour = (typeof COLOURS)[number];
export type Look = { mode: Mode; colour: Colour };

export const DEFAULT_LOOK: Look = { mode: "light", colour: "turmeric" };

/** Phones colour the bar above the page. These match the header. */
export const LIGHT_BARS: Record<Colour, string> = {
  turmeric: "#ffc42e",
  mint: "#8fe0b4",
  rose: "#ffb1c4",
  jamun: "#cdb8ff",
  blueberry: "#a3d2ff",
};
export const DARK_BAR = "#2a2320";

/** Read by the server, so the first picture already has the right colours. */
export const LOOK_COOKIE = "twiggy_look";

export const lookToText = ({ mode, colour }: Look) => `${mode}.${colour}`;

/** Anyone can change a cookie, so each part falls back on its own. */
export function lookFromText(text: string | undefined): Look {
  const [mode, colour] = (text ?? "").split(".");
  return {
    mode: MODES.find((name) => name === mode) ?? DEFAULT_LOOK.mode,
    colour: COLOURS.find((name) => name === colour) ?? DEFAULT_LOOK.colour,
  };
}
