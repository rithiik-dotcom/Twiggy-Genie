import type { ReactNode } from "react";
import type { Scene } from "@/domain/festivals";
import { nth } from "../motion/text";

/**
 * The moving drawing behind a festival. The words lie on the left, so the
 * drawing stays on the right. Every sky is dark enough for white text, and the
 * movements are in motion.css.
 */

const range = (count: number) => Array.from({ length: count }, (_, i) => i);
/** Spreads things out unevenly, but the same way on the server and here. */
const spread = (i: number, from: number, to: number, step = 0.618) => from + ((i * step) % 1) * (to - from);

const SKIES: Record<Scene, [string, string]> = {
  snow: ["#0d3b2c", "#14304f"],
  fireworks: ["#1b1446", "#3c1a5c"],
  kites: ["#17508a", "#2a72ad"],
  balloons: ["#14365e", "#1f4f7d"],
  colours: ["#5a1a6e", "#8a1f5c"],
  crescent: ["#0c3a40", "#14264f"],
  garland: ["#7a2416", "#a8431a"],
  flowers: ["#175238", "#2c5f2a"],
  lamps: ["#2a1046", "#561c3e"],
  bonfire: ["#16243f", "#33304f"],
  sun: ["#a83a12", "#b8560e"],
  rain: ["#1d3a4a", "#2c5566"],
  leaves: ["#5a2a16", "#7a4417"],
};

function Stars({ count = 12, colour = "#fff" }) {
  return range(count).map((i) => (
    <circle key={i} className="twinkle" style={nth(i)} cx={spread(i, 150, 396)} cy={spread(i, 8, 90, 0.37)} r={i % 3 ? 1.3 : 2} fill={colour} />
  ));
}

/** Falls from the top and starts again. */
function Falling({ count, straight, children }: { count: number; straight?: true; children: (i: number) => ReactNode }) {
  return range(count).map((i) => (
    <g key={i} transform={`translate(${spread(i, 150, 400)} -12)`}>
      <g className={straight ? "raining" : "falling"} style={nth(i)}>{children(i)}</g>
    </g>
  ));
}

function Firework({ x, y, size, colour, i }: { x: number; y: number; size: number; colour: string; i: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`}>
      <g className="firework" style={nth(i)} stroke={colour} strokeWidth="2.600" strokeLinecap="round">
        {range(12).map((ray) => (
          <path key={ray} d={ray % 2 ? "M0-10V-24" : "M0-12V-32"} transform={`rotate(${ray * 30})`} />
        ))}
      </g>
    </g>
  );
}

function Kite({ x, y, size, colours: [a, b], i }: { x: number; y: number; size: number; colours: [string, string]; i: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`}>
      <g className="kite" style={nth(i)}>
        <path d="M0 26c-8 26 14 40-4 74" fill="none" stroke="#fff" strokeOpacity="0.6" strokeWidth="1.200" />
        <path d="M0-28 24 0 0 26-24 0Z" fill={a} />
        <path d="M0-28 24 0H-24Z" fill={b} />
        <path d="M0-28V26M-24 0H24" stroke="#fff" strokeOpacity="0.5" />
        <path d="m-6 34 6-8 6 8Z" fill={b} />
      </g>
    </g>
  );
}

function Lantern({ x, length, colour, i }: { x: number; length: number; colour: string; i: number }) {
  return (
    <g transform={`translate(${x} 0)`}>
      <g className="hanging" style={nth(i)}>
        <path d={`M0-4V${length}`} stroke="#ffe3a1" strokeWidth="1.500" />
        <g transform={`translate(0 ${length})`}>
          <path d="M-8 0H8L5-7H-5Z" fill="#ffd36b" />
          <path d="M-8 0H8L13 12 8 26H-8L-13 12Z" fill={colour} />
          <path className="twinkle" style={nth(i)} d="M-3 3H3L6 12 3 23H-3L-6 12Z" fill="#fff3c4" />
          <path d="M-7 26H7L4 31H-4Z" fill="#ffd36b" />
        </g>
      </g>
    </g>
  );
}

function Diya({ x, y, size, i }: { x: number; y: number; size: number; i: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`}>
      <circle className="glow" style={nth(i)} cy="-18" r="34" fill="url(#halo)" />
      <path className="flame" style={nth(i)} d="M0-34c8 10 8 20 0 24-8-4-8-14 0-24Z" fill="#ffc42e" />
      <path className="flame" style={nth(i)} d="M0-24c4 6 4 11 0 13-4-2-4-7 0-13Z" fill="#fff3c4" />
      <path d="M-28-8H28C26 8 14 14 0 14S-26 8-28-8Z" fill="#c4501f" />
      <path d="M-28-8H28L25-2H-25Z" fill="#e5793a" />
      {range(5).map((dot) => (
        <circle key={dot} cx={-16 + dot * 8} cy="5" r="1.800" fill="#ffe08a" />
      ))}
    </g>
  );
}

function Balloon({ x, y, colour, i }: { x: number; y: number; colour: string; i: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className="kite" style={nth(i)}>
        <path d="M0 24c5 16-6 26 1 48" fill="none" stroke="#fff" strokeOpacity="0.5" />
        <path d="M0 24C-26 6-20-24 0-24S26 6 0 24Z" fill={colour} />
        <path d="M-9-8c0-6 4-10 8-11" fill="none" stroke="#fff" strokeOpacity="0.7" strokeWidth="3" strokeLinecap="round" />
      </g>
    </g>
  );
}

const PETALS = ["#ffb300", "#ff7a1a", "#ffd84a"];

function Marigold({ size = 1 }: { size?: number }) {
  return (
    <g transform={`scale(${size})`}>
      <circle r="9" fill="#ff8a1f" />
      <circle r="6" fill="#ffab2e" />
      <circle r="3" fill="#ffd05a" />
    </g>
  );
}

const SCENES: Record<Scene, ReactNode> = {
  snow: (
    <>
      <Stars />
      <path d="M120 180c40-40 110-52 160-28s90 4 130-14v50H120Z" fill="#dfeaf3" />
      <path d="M200 180c50-26 130-34 210-12v14H200Z" fill="#fff" />
      <g transform="translate(330 158)">
        <rect x="-5" y="-8" width="10" height="16" fill="#7a4a1c" />
        <path d="M0-112 26-74H14L36-42H20L46-6H-46L-20-42H-36L-14-74H-26Z" fill="#1f8a4c" />
        <path d="M0-112 26-74H14L36-42H20L46-6H0Z" fill="#176b3a" />
        <path d="M-20-42c14 8 30 6 40 0M-12-74c8 5 18 4 24 0M-32-20c20 12 48 10 64 0" fill="none" stroke="#ffe08a" strokeWidth="1.600" />
        {[[-13, -70], [6, -71], [-19, -38], [0, -36], [18, -40], [-30, -16], [-10, -11], [12, -11], [30, -16], [2, -90]].map(([x, y], i) => (
          <circle key={i} className="twinkle" style={nth(i)} cx={x} cy={y} r="3.600" fill={["#ff5a4a", "#ffc42e", "#7fd0ff"][i % 3]} />
        ))}
        <path className="glow" style={nth(0)} d="m0-128 4.500 10 11 1-8 7.500 2.500 11L0-104l-10 5.500 2.500-11-8-7.500 11-1Z" fill="#ffd84a" />
      </g>
      <g transform="translate(262 158)">
        <rect x="-14" y="-18" width="28" height="24" rx="2" fill="#cc2a1a" />
        <path d="M-3-18h6v24h-6ZM0-18c-12-10-12 2 0 0 12 2 12-10 0 0Z" fill="#ffe08a" stroke="#ffe08a" />
      </g>
      <g transform="translate(284 164)">
        <rect x="-10" y="-14" width="20" height="18" rx="2" fill="#2f7fc4" />
        <path d="M-2-14h4V4h-4Z" fill="#fff" />
      </g>
      <Falling count={18}>{(i) => <circle r={i % 3 ? 2 : 3.2} fill="#fff" />}</Falling>
    </>
  ),
  fireworks: (
    <>
      <Stars count={9} />
      <Firework x={318} y={56} size={1.5} colour="#ffd84a" i={0} />
      <Firework x={238} y={48} size={1.05} colour="#ff7f9c" i={1} />
      <Firework x={372} y={96} size={0.95} colour="#7fe0c3" i={2} />
      <Firework x={270} y={104} size={0.8} colour="#8fc7ff" i={3} />
      <path d="M150 180v-22h18v-14h16v20h14v-30h20v24h12v-40l9-10 9 10v36h14v-22h22v30h12v-44h20v38h14v-24h18v30h12v-38h20v34h20v42Z" fill="#120c30" />
      {range(14).map((i) => (
        <rect key={i} className="twinkle" style={nth(i)} x={spread(i, 172, 386)} y={spread(i, 156, 172, 0.37)} width="3.500" height="4.500" fill="#ffd36b" />
      ))}
    </>
  ),
  kites: (
    <>
      <circle className="glow" style={nth(0)} cx="356" cy="40" r="30" fill="#ffd05a" />
      <path className="drift" style={nth(1)} d="M170 44h52a11 11 0 0 0-8-19 16 16 0 0 0-30-3 12 12 0 0 0-14 22Z" fill="#fff" opacity="0.35" />
      <Kite x={300} y={66} size={1.15} colours={["#cc2a1a", "#ffc42e"]} i={0} />
      <Kite x={228} y={92} size={0.75} colours={["#7b3fa8", "#ff8fb0"]} i={2} />
      <Kite x={368} y={108} size={0.7} colours={["#1c7440", "#b7e36a"]} i={4} />
      <path d="M130 180c60-22 170-26 280-8v10H130Z" fill="#1c7440" />
    </>
  ),
  balloons: (
    <>
      <Stars count={8} />
      {[
        [232, 74, "#ff9933"],
        [266, 100, "#ffffff"],
        [298, 62, "#2f9e52"],
        [332, 92, "#ff9933"],
        [362, 58, "#ffffff"],
        [388, 100, "#2f9e52"],
      ].map(([x, y, colour], i) => (
        <Balloon key={i} x={x as number} y={y as number} colour={colour as string} i={i} />
      ))}
    </>
  ),
  colours: (
    <>
      {[
        [322, 70, 46, "#ff4f8b"],
        [250, 112, 34, "#ffc42e"],
        [376, 124, 38, "#2fc4a0"],
        [262, 42, 26, "#4aa8ff"],
        [330, 142, 26, "#a56bff"],
      ].map(([x, y, r, colour], i) => (
        <g key={i} transform={`translate(${x} ${y})`} fill={colour as string}>
          <g className="puff" style={nth(i)}>
            <circle r={r as number} opacity="0.85" />
            {range(9).map((dot) => (
              <circle key={dot} cx={(r as number) * (1.15 + (dot % 3) * 0.14)} r={2 + (dot % 3) * 1.6} transform={`rotate(${dot * 40})`} />
            ))}
          </g>
        </g>
      ))}
    </>
  ),
  crescent: (
    <>
      <Stars count={14} colour="#ffe9b0" />
      <path className="glow" style={nth(0)} d="M352 26a34 34 0 1 0 22 54 28 28 0 1 1-22-54Z" fill="#ffd76b" />
      <Lantern x={214} length={34} colour="#c4501f" i={0} />
      <Lantern x={252} length={62} colour="#1f8a7a" i={2} />
      <Lantern x={292} length={26} colour="#a03a78" i={4} />
      <path d="M170 180v-22h16v-20h6v20h18c0-20 14-30 26-36 12 6 26 16 26 36h20c0-14 9-22 18-26 9 4 18 12 18 26h16v-26h6v26h60v22Z" fill="#081f2b" />
    </>
  ),
  garland: (
    <>
      {range(6).map((i) => (
        <g key={i} transform={`translate(${196 + i * 38} ${i % 2 ? 16 : 8})`}>
          <g className="hanging" style={nth(i)}>
            {range(i % 2 ? 3 : 5).map((flower) => (
              <g key={flower} transform={`translate(0 ${flower * 14})`}>
                <Marigold />
              </g>
            ))}
            <path d="M0 0c8 10 8 24 0 34-8-10-8-24 0-34Z" transform={`translate(0 ${(i % 2 ? 3 : 5) * 14 - 6})`} fill="#3d9150" />
          </g>
        </g>
      ))}
      <path d="M170 0c14 18 30 18 44 8 14 10 24 18 38 8 14 0 24 4 38-8 14 12 24 18 38 8 14 0 26-2 38-8 12 8 22 8 34-8Z" fill="#2f7d42" />
      <Diya x={252} y={156} size={0.8} i={0} />
      <Diya x={318} y={150} size={1.05} i={1} />
      <Diya x={376} y={158} size={0.72} i={2} />
    </>
  ),
  flowers: (
    <>
      <g transform="translate(322 96)">
        <g className="turning">
          {[74, 56, 38, 20].map((radius, ring) => (
            <g key={radius}>
              {range(16 - ring * 3).map((i, _, all) => (
                <ellipse key={i} cy={-radius} rx={9 - ring} ry={12 - ring} transform={`rotate(${(i * 360) / all.length})`} fill={["#fff", "#ff7a1a", "#e0356b", "#ffd84a"][ring]} />
              ))}
            </g>
          ))}
          <circle r="10" fill="#8f1a4a" />
        </g>
      </g>
      <Falling count={8}>{(i) => <ellipse rx="4" ry="6" fill={PETALS[i % 3]} />}</Falling>
    </>
  ),
  lamps: (
    <>
      <Stars count={8} colour="#ffe9b0" />
      <Firework x={356} y={42} size={1} colour="#ffd84a" i={0} />
      <Firework x={262} y={46} size={0.75} colour="#ff8fb0" i={2} />
      <Diya x={222} y={150} size={0.72} i={0} />
      <Diya x={270} y={142} size={0.95} i={1} />
      <Diya x={328} y={146} size={1.25} i={2} />
      <Diya x={384} y={152} size={0.8} i={3} />
    </>
  ),
  bonfire: (
    <>
      <Stars count={16} />
      <circle cx="368" cy="34" r="15" fill="#f4efdc" />
      <path d="M130 180c50-30 90-54 130-40 34-30 70-22 150 6v36H130Z" fill="#0f1a30" />
      <circle className="glow" style={nth(0)} cx="312" cy="136" r="62" fill="url(#halo)" />
      <path className="flame" style={nth(0)} d="M312 84c28 32 26 56 0 70-26-14-28-38 0-70Z" fill="#ff7a1a" />
      <path className="flame" style={nth(2)} d="M312 108c16 20 15 34 0 44-15-10-16-24 0-44Z" fill="#ffd05a" />
      <path d="m282 162 60-12M282 150l60 12" stroke="#7a4a1c" strokeWidth="9" strokeLinecap="round" />
      {range(7).map((i) => (
        <circle key={i} className="spark" style={nth(i)} cx={spread(i, 294, 330)} cy="118" r="1.800" fill="#ffc42e" />
      ))}
    </>
  ),
  sun: (
    <>
      <g transform="translate(326 78)">
        <g className="turning" stroke="#ffd05a" strokeWidth="7" strokeLinecap="round">
          {range(12).map((i) => (
            <path key={i} d="M0-52V-66" transform={`rotate(${i * 30})`} />
          ))}
        </g>
        <circle r="40" fill="#ffc42e" />
        <circle r="31" fill="#ffd866" />
      </g>
      <path d="M130 180c60-26 170-30 280-8v10H130Z" fill="#7a2a0c" />
      <path className="drift" style={nth(1)} d="M196 60h46a10 10 0 0 0-7-17 14 14 0 0 0-27-3 11 11 0 0 0-12 20Z" fill="#fff" opacity="0.4" />
    </>
  ),
  rain: (
    <>
      {[[232, 52, 1], [330, 44, 1.35]].map(([x, y, size], i) => (
        <g key={i} transform={`translate(${x} ${y}) scale(${size})`}>
          <path className="drift" style={nth(i * 2)} d="M-34 12h70a15 15 0 0 0-8-28 22 22 0 0 0-41-6 17 17 0 0 0-21 34Z" fill="#c9dbe4" />
        </g>
      ))}
      <Falling count={24} straight>{() => <path d="M0 0-3 12" stroke="#a9dcf2" strokeWidth="2" strokeLinecap="round" />}</Falling>
      <g transform="translate(310 148)">
        <g className="kite" style={nth(1)}>
          <path d="M0-34V20c0 10 14 10 14 0" fill="none" stroke="#f4efdc" strokeWidth="3.500" strokeLinecap="round" />
          <path d="M-46 0C-42-46 42-46 46 0 36-8 24-8 15 0 8-8-8-8-15 0-24-8-36-8-46 0Z" fill="#cc2a1a" />
          <path d="M-15 0C-14-24-6-34 0-35 6-34 14-24 15 0 8-8-8-8-15 0Z" fill="#ffc42e" />
        </g>
      </g>
    </>
  ),
  leaves: (
    <>
      <circle className="glow" style={nth(0)} cx="344" cy="56" r="32" fill="#ffc42e" opacity="0.85" />
      <path d="M130 180c60-34 150-40 280-12v14H130Z" fill="#3d1c0e" />
      <Falling count={14}>
        {(i) => <path d="M0 8C-10 0-6-10 0-14 6-10 10 0 0 8Z" fill={["#ff9a3c", "#ffc42e", "#e0532a"][i % 3]} />}
      </Falling>
    </>
  ),
};

export function FestivalScene({ scene }: { scene: Scene }) {
  const [from, to] = SKIES[scene];
  return (
    <div className="absolute inset-0" style={{ background: `linear-gradient(105deg, ${from}, ${to})` }} aria-hidden="true">
      {/* As tall as the banner. A narrow one cuts the empty left side off. */}
      <svg viewBox="0 0 400 180" className="absolute inset-y-0 right-0 h-full w-auto max-w-none">
        <radialGradient id="halo">
          <stop stopColor="#ffb52e" stopOpacity="0.55" />
          <stop offset="1" stopColor="#ffb52e" stopOpacity="0" />
        </radialGradient>
        {SCENES[scene]}
      </svg>
    </div>
  );
}
