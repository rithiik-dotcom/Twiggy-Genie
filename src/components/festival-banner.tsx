import Link from "next/link";
import type { Today } from "@/domain/festivals";
import type { Suggestion } from "@/server/suggestions";
import { DishArt } from "./art/dish-art";
import { FestivalScene } from "./art/festival-scene";
import { nth, Words } from "./motion/text";

const CHIP =
  "deal-in group flex shrink-0 cursor-pointer items-center gap-2 rounded-full bg-white py-1 pr-4 pl-1 text-left text-base font-semibold text-[#2b1613] transition-transform hover:scale-[1.03] active:scale-95 focus-visible:outline-white";

export type Celebration = Pick<Today, "title" | "line" | "scene"> & { dishes: Suggestion[] };

/**
 * The festival or season of the day, with dishes that suit it. In the chat a
 * dish is asked for at once. Elsewhere it is searched for.
 */
export function FestivalBanner({
  celebration: { title, line, scene, dishes },
  onPick,
  className = "",
}: {
  celebration: Celebration;
  onPick?: (ask: string) => void;
  className?: string;
}) {
  return (
    <section aria-label={title} className={`deal-in relative isolate shrink-0 overflow-hidden rounded-3xl text-white ${className}`}>
      <FestivalScene scene={scene} />
      <div className="relative bg-linear-to-r from-black/65 via-black/30 to-transparent p-4 sm:from-black/45 sm:via-black/20 sm:p-6">
        <h2 className="max-w-[12ch] text-2xl leading-[1.1] sm:max-w-[15ch] sm:text-4xl">
          <Words text={title} start={3} />
        </h2>
        <p className="rise-in mt-2 max-w-[19ch] leading-snug sm:max-w-xs" style={nth(7)}>{line}</p>
        {dishes.length > 0 && (
          <ul className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
            {dishes.map(({ dish, ask }, i) => {
              const inside = (
                <>
                  <DishArt name={dish} className="size-9 rounded-full" />
                  <span className="pt-0.5">{dish}</span>
                </>
              );
              return (
                <li key={dish} className="shrink-0">
                  {onPick ? (
                    <button type="button" onClick={() => onPick(ask)} className={CHIP} style={nth(9 + i)}>
                      {inside}
                    </button>
                  ) : (
                    <Link href={`/restaurants?q=${encodeURIComponent(dish)}`} className={CHIP} style={nth(9 + i)}>
                      {inside}
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
