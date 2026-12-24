export type Mood = "still" | "idle" | "wave" | "cook" | "listen" | "happy" | "lost";

/** Worn over the twig on festive days. */
const HATS = {
  christmas: (
    <>
      <path d="M36 24C42 2 66-8 88 8c6 5 7 12 5 17-6-6-10-6-13-4 0 0-2 5-2 7Z" fill="#cc2a1a" />
      <circle cx="93" cy="27" r="6" fill="#fff" />
      <rect x="32" y="20" width="50" height="11" rx="5.500" fill="#fff" />
    </>
  ),
  "new-year": (
    <>
      <path d="M40 24 60-14 80 24Z" fill="#5f35b8" />
      <path d="m47 11 28 4M53-1l15 2" stroke="#ffc42e" strokeWidth="4" />
      <circle cx="60" cy="-14" r="6" fill="#ff5a8a" />
      <rect x="37" y="20" width="46" height="7" rx="3.500" fill="#ffc42e" />
    </>
  ),
};
export type Hat = keyof typeof HATS;
export const hatFor = (id: string): Hat | undefined => (id in HATS ? (id as Hat) : undefined);

/**
 * Genie: steam that rises from a bowl, with a twig on its head. The moods only
 * change which parts move, so they are all in motion.css.
 */
export function Genie({ mood = "idle", hat, className = "" }: { mood?: Mood; hat?: Hat; className?: string }) {
  return (
    <svg viewBox="0 0 120 132" className={`genie ${hat ? "overflow-visible" : ""} ${className}`} data-mood={mood} aria-hidden="true">
      <ellipse cx="60" cy="127" rx="30" ry="4" fill="#2b1613" opacity="0.14" />
      <g className="genie-steam" fill="none" stroke="var(--genie-steam, #e9e2de)" strokeWidth="3.500" strokeLinecap="round">
        <path d="M22 78c-6-5 5-9-1-16" />
        <path d="M100 80c6-6-5-9 1-17" />
      </g>
      <path d="M18 92a42 9 0 0 1 84 0Z" fill="#8f1a0e" />
      <g className="genie-body">
        <path
          d="M50 96C36 86 66 82 56 73 38 70 31 58 32 44 33 27 45 17 61 17c17 0 29 12 28 29-1 13-8 21-15 27-5 5-1 16-8 23Z"
          fill="var(--genie-skin, #ffc42e)"
        />
        <path d="M40 40c2-9 9-15 18-16" fill="none" stroke="#fff" strokeOpacity="0.6" strokeWidth="4" strokeLinecap="round" />
        <g className={hat ? "hidden" : "genie-twig"}>
          <path d="M61 18c-1-5 1-8 3-11" fill="none" stroke="#7a4a1c" strokeWidth="3" strokeLinecap="round" />
          <path d="M64 9c1-6 7-9 15-8 0 7-7 12-15 8Z" fill="#1c7440" />
          <path d="M62 13c-3-4-8-5-13-3 2 5 8 7 13 3Z" fill="#4d9a3f" />
        </g>
        {hat && <g className="genie-hat">{HATS[hat]}</g>}
        <g className="genie-arm">
          <path d="M86 58c8 0 12-5 14-12" fill="none" stroke="var(--genie-skin, #ffc42e)" strokeWidth="8" strokeLinecap="round" />
        </g>
        <g className="genie-face">
          <g className="genie-eyes" fill="#2b1613">
            <ellipse cx="51" cy="44" rx="3.600" ry="4.600" />
            <ellipse cx="71" cy="44" rx="3.600" ry="4.600" />
          </g>
          <g fill="#cc2a1a" opacity="0.35">
            <circle cx="43" cy="53" r="4" />
            <circle cx="79" cy="53" r="4" />
          </g>
          {mood === "lost" ? (
            <path d="M54 59c4-4 10-4 14 0" fill="none" stroke="#2b1613" strokeWidth="3" strokeLinecap="round" />
          ) : (
            <path d="M53 53c2 8 14 8 16 0Z" fill="#2b1613" stroke="#2b1613" strokeWidth="2" strokeLinejoin="round" />
          )}
        </g>
      </g>
      <g className="genie-spoon">
        <path d="M84 98 97 58" stroke="#b9854b" strokeWidth="5" strokeLinecap="round" />
        <ellipse cx="98" cy="54" rx="6" ry="8" transform="rotate(18 98 54)" fill="#cf9c60" />
      </g>
      <g className="genie-bubbles" fill="#ffe08a">
        <circle cx="40" cy="91" r="3.500" />
        <circle cx="60" cy="92" r="2.600" />
        <circle cx="78" cy="91" r="3" />
      </g>
      <path d="M18 91h84c0 20-13 34-29 34H47C31 125 18 111 18 91Z" fill="#cc2a1a" />
      <path d="M27 98c2 10 8 17 16 20" fill="none" stroke="#fff" strokeOpacity="0.4" strokeWidth="4" strokeLinecap="round" />
      <rect x="14" y="88" width="92" height="7" rx="3.500" fill="#e5533a" />
    </svg>
  );
}
