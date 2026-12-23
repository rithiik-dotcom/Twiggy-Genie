import { Flame, Star } from "lucide-react";
import { VEG_TYPES } from "@/domain/food";

const MARKS: Record<(typeof VEG_TYPES)[number], [label: string, colour: string]> = {
  veg: ["Vegetarian", "#1c7440"],
  egg: ["Contains egg", "#c98500"],
  nonveg: ["Non-vegetarian", "#a3281b"],
};

/** The square mark that Indian food packets carry. */
export function VegMark({ type }: { type: keyof typeof MARKS }) {
  const [label, colour] = MARKS[type];
  return (
    <svg viewBox="0 0 16 16" className="size-4 shrink-0" role="img" aria-label={label}>
      <rect x="1" y="1" width="14" height="14" rx="2.500" fill="#fff" stroke={colour} strokeWidth="1.800" />
      {type === "nonveg" ? (
        <path d="M8 4l4.300 7.600H3.700z" fill={colour} />
      ) : (
        <circle cx="8" cy="8" r="3.700" fill={colour} />
      )}
    </svg>
  );
}

export function Rating({ value }: { value: number }) {
  return (
    <span className="inline-flex items-center gap-1 font-semibold">
      <Star className="size-4 fill-leaf text-leaf" aria-hidden="true" />
      <span className="sr-only">Rated</span>
      {value.toFixed(1)}
    </span>
  );
}

export function Spice({ level }: { level: number }) {
  if (level === 0) return null;
  return (
    <span className="inline-flex items-center" role="img" aria-label={`Spice level ${level} of 5`}>
      {Array.from({ length: level }, (_, i) => (
        <Flame key={i} className="-mr-0.5 size-4 fill-chilli text-chilli" aria-hidden="true" />
      ))}
    </span>
  );
}

export const allergenName = (allergen: string) => allergen.replaceAll("_", " ");
