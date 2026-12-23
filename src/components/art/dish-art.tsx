import type { ReactNode } from "react";
import { nth } from "../motion/text";
import { seeded, type Random } from "@/domain/seeded";

/*
 * The dataset has no photos, so every dish is drawn, seen from above with the
 * light from the top left. Shapes are placed by a random generator seeded with
 * the dish name, so a dish always looks the same, on the server and in the
 * browser.
 */

type Point = [x: number, y: number];

const round = (value: number) => Math.round(value * 10) / 10;

/*
 * React may render a component more than once, so components take a `seed` and
 * make their own generator. Sharing one would give new places on every render.
 */

/** Points spread over a disc, kept `gap` apart where there is room. */
function scatter(random: Random, count: number, radius: number, gap = 0): Point[] {
  const points: Point[] = [];
  for (let tries = 0; points.length < count && tries < count * 40; tries++) {
    const angle = random() * Math.PI * 2;
    const distance = Math.sqrt(random()) * radius;
    const x = round(100 + Math.cos(angle) * distance);
    const y = round(100 + Math.sin(angle) * distance);
    const relaxed = tries > count * 25 ? 0.6 : 1;
    if (points.every(([a, b]) => Math.hypot(a - x, b - y) >= gap * relaxed)) {
      points.push([x, y]);
    }
  }
  return points;
}

/** Many short strokes in one path, for rice, sev and garnish. */
function strokes(random: Random, points: Point[], length: number) {
  return points
    .map(([x, y]) => {
      const angle = random() * Math.PI;
      const dx = round((Math.cos(angle) * length) / 2);
      const dy = round((Math.sin(angle) * length) / 2);
      return `M${round(x - dx)} ${round(y - dy)}l${dx * 2} ${dy * 2}`;
    })
    .join("");
}

const Shadow = ({ r, x = 100, y = 100 }: { r: number; x?: number; y?: number }) => (
  <circle cx={x + r * 0.07} cy={y + r * 0.12} r={r} fill="#1c0b05" opacity="0.24" />
);

function Steel({ r = 86, x = 100, y = 100 }: { r?: number; x?: number; y?: number }) {
  return (
    <>
      <Shadow r={r} x={x} y={y} />
      <circle cx={x} cy={y} r={r} fill="#b9c0c6" />
      <circle cx={x} cy={y} r={r * 0.965} fill="#eef1f3" />
      <circle cx={x} cy={y} r={r * 0.88} fill="#c3cad0" />
      <circle cx={x + r * 0.015} cy={y + r * 0.02} r={r * 0.86} fill="#dde2e6" />
    </>
  );
}

function Bowl({
  r = 84,
  x = 100,
  y = 100,
  rim = "#f5f2ee",
  wall = "#cfc6bd",
  food,
}: {
  r?: number;
  x?: number;
  y?: number;
  rim?: string;
  wall?: string;
  food: string;
}) {
  return (
    <>
      <Shadow r={r} x={x} y={y} />
      <circle cx={x} cy={y} r={r} fill={rim} />
      <circle cx={x} cy={y} r={r * 0.9} fill={wall} />
      <circle cx={x + r * 0.02} cy={y + r * 0.03} r={r * 0.85} fill={food} />
      <path
        d={`M${x - r * 0.62} ${y + r * 0.44}A${r * 0.77} ${r * 0.77} 0 0 1 ${x + r * 0.44} ${y - r * 0.62}`}
        fill="none"
        stroke="#1c0b05"
        strokeWidth={r * 0.1}
        strokeLinecap="round"
        opacity="0.13"
      />
    </>
  );
}

const Katori = (props: { x: number; y: number; r?: number; food: string }) => (
  <Bowl r={20} rim="#f7f8f9" wall="#a9b1b8" {...props} />
);

function Coriander({ at }: { at: Point[] }) {
  return at.map(([x, y], i) => (
    <g key={i} transform={`translate(${x} ${y}) rotate(${i * 67})`}>
      <path d="M0 6V-1" stroke="#2c6b2f" strokeWidth="1.6" />
      <circle cx="-3.4" cy="-1" r="3.6" fill="#3f8f3c" />
      <circle cx="3.4" cy="-1" r="3.6" fill="#3f8f3c" />
      <circle cy="-5" r="3.9" fill="#5cad4c" />
    </g>
  ));
}

function Chunks({
  at,
  size,
  colour,
  light,
  soft = 0.32,
  grill = false,
}: {
  at: Point[];
  size: number;
  colour: string;
  light: string;
  soft?: number;
  grill?: boolean;
}) {
  return at.map(([x, y], i) => {
    const width = size * (0.9 + (i % 3) * 0.16);
    const rounding = size * soft;
    return (
      <g key={i} transform={`translate(${x} ${y}) rotate(${(i * 53) % 180})`}>
        <rect x={-width / 2 + 2} y={-size / 2 + 3} width={width} height={size} rx={rounding} fill="#1c0b05" opacity="0.28" />
        <rect x={-width / 2} y={-size / 2} width={width} height={size} rx={rounding} fill={colour} />
        <rect x={-width / 2 + 2} y={-size / 2 + 1.5} width={width - 5} height={size * 0.55} rx={rounding * 0.8} fill={light} />
        {grill && (
          <path
            d={`M${-width / 4} ${-size / 2 + 2}V${size / 2 - 2}M${width / 5} ${-size / 2 + 2}V${size / 2 - 2}`}
            stroke="#5a2410"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        )}
      </g>
    );
  });
}

const Rings = ({ at, r = 9, colour = "#b5426f" }: { at: Point[]; r?: number; colour?: string }) =>
  at.map(([x, y], i) => (
    <g key={i} fill="none">
      <circle cx={x} cy={y} r={r} stroke={colour} strokeWidth="2.6" />
      <circle cx={x} cy={y} r={r - 2.4} stroke="#f3d3e0" strokeWidth="2.2" />
    </g>
  ));

const Lemon = ({ x, y }: { x: number; y: number }) => (
  <g transform={`translate(${x} ${y})`}>
    <circle cx="1.5" cy="2.5" r="13" fill="#1c0b05" opacity="0.22" />
    <circle r="13" fill="#e9b90c" />
    <circle r="10.6" fill="#fdf3b8" />
    {[0, 60, 120, 180, 240, 300].map((turn) => (
      <path key={turn} d="M0 -1.5L3.6 -8.4A9.4 9.4 0 0 0 -3.6 -8.4Z" fill="#f7d940" transform={`rotate(${turn})`} />
    ))}
  </g>
);

const EggHalf = ({ x, y, turn }: { x: number; y: number; turn: number }) => (
  <g transform={`translate(${x} ${y}) rotate(${turn})`}>
    <ellipse cx="2" cy="4" rx="16" ry="20" fill="#1c0b05" opacity="0.25" />
    <ellipse rx="16" ry="20" fill="#fffdf7" />
    <circle cy="2" r="9" fill="#f29c12" />
    <circle cx="-2" cy="-0.5" r="4.6" fill="#ffc14a" />
  </g>
);

function Rice({
  seed,
  base,
  grain,
  accent,
  children,
}: {
  seed: number;
  base: string;
  grain: string;
  accent: string;
  children?: ReactNode;
}) {
  const random = seeded(seed);
  return (
    <>
      <Bowl rim="#a4502b" wall="#6d2f17" food={base} />
      <g fill="none" strokeLinecap="round" strokeWidth="3.4">
        <path d={strokes(random, scatter(random, 190, 66), 9)} stroke={grain} />
        <path d={strokes(random, scatter(random, 65, 66), 9)} stroke={accent} />
        <path d={strokes(random, scatter(random, 90, 62), 8)} stroke="#fffaf0" />
      </g>
      {children}
    </>
  );
}

type CurryLook = {
  sauce: string;
  shine: string;
  colour: string;
  light: string;
  size?: number;
  cream?: boolean;
  soft?: number;
};

function Curry({ seed, look, children }: { seed: number; look: CurryLook; children?: ReactNode }) {
  const random = seeded(seed);
  const pieces = scatter(random, 9, 50, (look.size ?? 24) * 1.15);
  return (
    <>
      <Bowl rim="#c9743a" wall="#7a3513" food={look.sauce} />
      <path d="M50 118c6 34 52 48 82 24 M58 72c16-22 46-28 68-14" fill="none" stroke={look.shine} strokeWidth="9" strokeLinecap="round" opacity="0.75" />
      {children ?? <Chunks at={pieces} size={look.size ?? 24} colour={look.colour} light={look.light} soft={look.soft} />}
      {look.cream && (
        <path d="M64 112c4-34 58-40 64-10 5 24-34 32-40 12-4-14 16-20 22-9" fill="none" stroke="#fff4df" strokeWidth="4.4" strokeLinecap="round" />
      )}
      <Coriander at={scatter(random, 8, 56, 20)} />
    </>
  );
}

function Noodles({ seed, colour, light }: { seed: number; colour: string; light: string }) {
  const random = seeded(seed);
  const strand = () => {
    const angle = random() * Math.PI * 2;
    const from: Point = [100 + Math.cos(angle) * 60, 100 + Math.sin(angle) * 60];
    const to: Point = [100 - Math.cos(angle + random()) * 58, 100 - Math.sin(angle + random()) * 58];
    const bend = () => round(100 + (random() - 0.5) * 110);
    return `M${round(from[0])} ${round(from[1])}C${bend()} ${bend()} ${bend()} ${bend()} ${round(to[0])} ${round(to[1])}`;
  };
  const strands = (count: number) => Array.from({ length: count }, strand).join("");
  return (
    <>
      <Bowl rim="#27313a" wall="#151b20" food="#8d4a17" />
      <g fill="none" strokeLinecap="round">
        {[0, 1, 2].map((layer) => (
          <g key={layer}>
            <path d={strands(9)} stroke="#8d4a17" strokeWidth="8" />
            <path d={strands(9)} stroke={colour} strokeWidth="5.6" />
            <path d={strands(6)} stroke={light} strokeWidth="4" />
          </g>
        ))}
        <path d={strokes(random, scatter(random, 14, 54, 14), 20)} stroke="#e2571e" strokeWidth="5" />
        <path d={strokes(random, scatter(random, 14, 54, 14), 18)} stroke="#5aa845" strokeWidth="5" />
      </g>
    </>
  );
}

function Flatbread({ x, y, r, seed }: { x: number; y: number; r: number; seed: number }) {
  const spots = scatter(seeded(seed), 24, r * 0.84, r * 0.2);
  return (
    <g transform={`translate(${x - 100} ${y - 100})`}>
      <Shadow r={r} />
      <circle cx="100" cy="100" r={r} fill="#c9822f" />
      <circle cx="98.5" cy="98" r={r * 0.95} fill="#ecb765" />
      {spots.map(([a, b], i) => (
        <ellipse key={i} cx={a} cy={b} rx={round(r * (0.05 + (i % 4) * 0.025))} ry={round(r * (0.04 + (i % 3) * 0.018))} fill={i % 3 ? "#c77c2c" : "#8e4a17"} opacity="0.75" />
      ))}
    </g>
  );
}

function Bun({ x, y, filling }: { x: number; y: number; filling: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle cx="4" cy="8" r="42" fill="#1c0b05" opacity="0.24" />
      {Array.from({ length: 14 }, (_, i) => (
        <circle key={i} cx={round(Math.cos(i * 0.449) * 35)} cy={round(Math.sin(i * 0.449) * 35 + 3)} r="8" fill={i % 3 ? filling : "#4d9a3f"} />
      ))}
      <circle r="37" fill="#b5651d" />
      <circle cx="-2" cy="-3" r="33" fill="#dd9137" />
      <path d="M-22 -8A24 24 0 0 1 6 -26" fill="none" stroke="#f8cd84" strokeWidth="8" strokeLinecap="round" />
    </g>
  );
}

function Wrap({ y, filling }: { y: number; filling: string }) {
  return (
    <g transform={`translate(0 ${y})`}>
      <rect x="24" y="-13" width="158" height="42" rx="20" fill="#1c0b05" opacity="0.24" />
      <rect x="20" y="-21" width="158" height="42" rx="20" fill="#c67f31" />
      <rect x="22" y="-20" width="150" height="24" rx="12" fill="#eebc6c" />
      <path d="M40 -12h9M58 3h12M84 -9h7M98 6h9" stroke="#9c5519" strokeWidth="5" strokeLinecap="round" />
      <path d="M116 -23h48a16 23 0 0 1 0 46h-48l7-9-7-9 7-10-7-9z" fill="#f4f6f7" />
      <path d="M126 -12h42M126 2h46M128 14h36" stroke="#ccd3d8" strokeWidth="3" strokeLinecap="round" />
      <ellipse cx="28" cy="0" rx="12" ry="20" fill="#f6d59b" />
      <ellipse cx="28" cy="0" rx="8.5" ry="15.5" fill={filling} />
      <circle cx="26" cy="-6" r="3.6" fill="#5cad4c" />
      <circle cx="30" cy="5" r="3.6" fill="#b5426f" />
    </g>
  );
}

function Leaves({ seed }: { seed: number }) {
  return scatter(seeded(seed), 24, 56, 15).map(([x, y], i) => (
    <g key={i} transform={`translate(${x} ${y}) rotate(${i * 71})`}>
      <path d="M0 -21C15 -15 15 10 0 21C-15 10 -15 -15 0 -21Z" fill={["#3f8f3c", "#6fb84f", "#2f7434"][i % 3]} />
      <path d="M0 -15V16" stroke="#b9dd8f" strokeWidth="1.7" />
    </g>
  ));
}

const Tomatoes = ({ at }: { at: Point[] }) =>
  at.map(([x, y], i) => (
    <g key={i}>
      <circle cx={x + 1.5} cy={y + 3} r="10" fill="#1c0b05" opacity="0.25" />
      <circle cx={x} cy={y} r="10" fill="#c8291b" />
      <circle cx={x - 2} cy={y - 2.5} r="6.5" fill="#ea5140" />
    </g>
  ));

function Balls({ at, r, colour, light, flecks }: { at: Point[]; r: number; colour: string; light: string; flecks?: string }) {
  return at.map(([x, y], i) => (
    <g key={i} transform={`translate(${x} ${y}) rotate(${i * 40})`}>
      <circle cx="2" cy="5" r={r} fill="#1c0b05" opacity="0.25" />
      <circle r={r} fill={colour} />
      <circle cx={-r * 0.12} cy={-r * 0.14} r={r * 0.8} fill={light} />
      {flecks && (
        <path d="M-7 -3l6 3M3 -8l3 6M-3 7l7 -2M7 3l4 5" stroke={flecks} strokeWidth="3" strokeLinecap="round" />
      )}
    </g>
  ));
}

const Prawns = ({ at }: { at: Point[] }) =>
  at.map(([x, y], i) => (
    <g key={i} transform={`translate(${x} ${y}) rotate(${i * 77})`} fill="none" strokeLinecap="round">
      <path d="M-13 13A17 17 0 1 1 15 9" stroke="#1c0b05" strokeWidth="13" opacity="0.22" transform="translate(2 4)" />
      <path d="M-13 13A17 17 0 1 1 15 9" stroke="#e8602c" strokeWidth="13" />
      <path d="M-13 13A17 17 0 1 1 15 9" stroke="#ffb08a" strokeWidth="8" strokeDasharray="5 5" strokeLinecap="butt" />
      <path d="M15 9l9 7M15 9l1 12" stroke="#c23f17" strokeWidth="5" />
    </g>
  ));

const Crab = () => (
  <g strokeLinecap="round" strokeLinejoin="round">
    <g fill="none" stroke="#b3321a" strokeWidth="7">
      <path d="M76 98L48 88L42 100M76 108L46 112L44 126M80 118L58 134L62 146" />
      <path d="M124 98L152 88L158 100M124 108L154 112L156 126M120 118L142 134L138 146" />
      <path d="M82 86L64 66M118 86L136 66" strokeWidth="9" />
    </g>
    <path d="M64 70C44 62 46 38 62 36L62 52L74 42C82 56 76 70 64 70ZM136 70C156 62 154 38 138 36L138 52L126 42C118 56 124 70 136 70Z" fill="#d4442a" />
    <ellipse cx="103" cy="111" rx="37" ry="28" fill="#1c0b05" opacity="0.25" />
    <ellipse cx="100" cy="104" rx="37" ry="28" fill="#c93a20" />
    <ellipse cx="97" cy="99" rx="29" ry="19" fill="#ec6a45" />
    <circle cx="90" cy="80" r="4" fill="#1c0b05" />
    <circle cx="110" cy="80" r="4" fill="#1c0b05" />
  </g>
);

function Squares({ colour, light, nuts }: { colour: string; light: string; nuts: string }) {
  return ([[74, 76, -14], [128, 98, 12], [84, 134, 6]] as const).map(([x, y, turn], i) => (
    <g key={i} transform={`translate(${x} ${y}) rotate(${turn})`}>
      <rect x="-24" y="-20" width="52" height="52" rx="7" fill="#1c0b05" opacity="0.25" />
      <rect x="-26" y="-26" width="52" height="52" rx="7" fill={colour} />
      <rect x="-23" y="-24" width="44" height="42" rx="6" fill={light} />
      {([[-13, -12, 20], [6, -14, 80], [-6, 3, 130], [12, 6, 40], [-15, 12, 0]] as const).map(([a, b, r]) => (
        <ellipse key={r} cx={a} cy={b} rx="6" ry="4" fill={nuts} transform={`rotate(${r} ${a} ${b})`} />
      ))}
    </g>
  ));
}

const Fish = () => (
  <g transform="rotate(-24 100 100)">
    <path d="M30 108C54 66 114 66 142 98L176 76C170 98 172 112 178 132L142 112C114 144 54 146 30 108Z" fill="#1c0b05" opacity="0.25" transform="translate(4 7)" />
    <path d="M30 104C54 62 114 62 142 94L176 72C170 94 172 108 178 128L142 108C114 140 54 142 30 104Z" fill="#a4470f" />
    <path d="M36 101C58 68 112 68 138 97C112 116 58 122 36 101Z" fill="#dc7d28" />
    <path d="M70 80l10 40M90 76l10 46M110 80l8 36" stroke="#6b2a08" strokeWidth="5" strokeLinecap="round" />
    <circle cx="50" cy="97" r="4.5" fill="#fff" />
    <circle cx="50" cy="97" r="2.4" fill="#1c0b05" />
  </g>
);

const THALI_BOWLS = ["#e8a417", "#8a2f12", "#fffaf0", "#3b7d35", "#d9541e"].map(
  (food, i) => {
    const angle = -2.75 + i * 0.63;
    return {
      food,
      x: round(100 + Math.cos(angle) * 60),
      y: round(100 + Math.sin(angle) * 60),
    };
  },
);

/** `layOut` puts the pieces on the plate one by one. */
export function Thali({ layOut = false }: { layOut?: boolean }) {
  const random = seeded("thali");
  const [dal, curry, raita, spinach, sambar] = THALI_BOWLS;
  /** Points inside one of the small bowls. */
  const inside = ({ x, y }: { x: number; y: number }, count: number, gap: number) =>
    scatter(random, count, 11, gap).map(([a, b]): Point => [round(a - 100 + x), round(b - 100 + y)]);
  return (
    <g className={layOut ? "lay-out" : undefined}>
      <g className="thali-plate">
        <Steel r={92} />
      </g>
      {THALI_BOWLS.map((bowl, i) => (
        <g key={bowl.food} className="thali-piece" style={nth(i)}>
          <Katori r={18.5} {...bowl} />
        </g>
      ))}
      <g className="thali-piece" style={nth(5)}>
        <g strokeLinecap="round">
          <path d={strokes(random, inside(dal, 16, 4), 1.6)} stroke="#ffd76a" strokeWidth="2.2" />
          <path d={strokes(random, inside(dal, 5, 7), 4)} stroke="#b8321a" strokeWidth="1.3" />
          <path d={strokes(random, inside(raita, 9, 5), 2.4)} stroke="#8fc06a" strokeWidth="1.5" />
          <path d={strokes(random, inside(sambar, 7, 6), 3.4)} stroke="#f7b23c" strokeWidth="2" />
        </g>
        <Balls at={inside(curry, 7, 7.5)} r={3.6} colour="#a86a2a" light="#deb06a" />
        <Chunks at={inside(spinach, 5, 9)} size={6.4} colour="#e6cf98" light="#fffaf0" soft={0.15} />
        {[dal, curry, sambar].map(({ x, y, food }) => (
          <g key={food} transform={`translate(${x + 2} ${y + 3}) scale(0.42)`}>
            <Coriander at={[[0, 0]]} />
          </g>
        ))}
      </g>
      <g className="thali-piece" style={nth(6)}>
        <Flatbread x={67} y={124} r={31} seed={random()} />
      </g>
      <g className="thali-piece" style={nth(8)}>
        <g transform="translate(20 18)">
          <circle cx="103" cy="105" r="29" fill="#1c0b05" opacity="0.2" />
          <circle cx="100" cy="100" r="29" fill="#e2d5bd" />
          <circle cx="98.5" cy="98" r="26.5" fill="#f1e8d5" />
          <g strokeWidth="1.7" strokeLinecap="round">
            <path d={strokes(random, scatter(random, 150, 25), 4.4)} stroke="#d9caac" />
            <path d={strokes(random, scatter(random, 190, 25), 4.4)} stroke="#fffdf8" />
            <path d={strokes(random, scatter(random, 12, 22, 6), 2.4)} stroke="#7a4a1c" strokeWidth="1" />
          </g>
        </g>
      </g>
      <g className="thali-piece" style={nth(10)}>
        <Lemon x={100} y={162} />
      </g>
      <g className="thali-piece" style={nth(11)}>
        <Balls at={[[150, 148]]} r={12} colour="#6d2a0d" light="#a14a1b" />
      </g>
    </g>
  );
}

type Draw = (random: Random) => ReactNode;

function curry(look: CurryLook): Draw {
  return function drawCurry(random) {
    return <Curry seed={random()} look={look} />;
  };
}

const YELLOW = "#ffc42e";
const CHILLI = "#e5533a";
const LEAF = "#7dbb6b";
const PINK = "#f7b3bd";
const SKY = "#9fd3dc";
const PLUM = "#7b3350";

/** The first match wins, so special names come before general ones. */
const DISHES: [match: RegExp, background: string, draw: Draw][] = [
  [/dosa/i, LEAF, () => (
    <>
      <Steel />
      <g transform="rotate(-22 100 100)">
        <rect x="14" y="86" width="178" height="46" rx="22" fill="#1c0b05" opacity="0.24" />
        <rect x="10" y="78" width="178" height="46" rx="22" fill="#b8651a" />
        <rect x="13" y="79" width="170" height="30" rx="15" fill="#e9a740" />
        <path d="M30 90c30-6 60-5 90-1M50 101c34-5 72-4 106 0" fill="none" stroke="#f8d07d" strokeWidth="5" strokeLinecap="round" />
        <path d="M42 113h20M78 115h34M128 113h26" stroke="#8a4410" strokeWidth="4" strokeLinecap="round" />
        <ellipse cx="180" cy="101" rx="8" ry="20" fill="#8a4410" />
        <ellipse cx="181" cy="101" rx="4.5" ry="14" fill="#f4c64f" />
      </g>
      <Katori x={70} y={48} food="#fffaf0" />
      <Katori x={128} y={156} food="#d9541e" />
      <Coriander at={[[70, 48], [128, 155]]} />
    </>
  )],
  [/idli/i, SKY, () => (
    <>
      <Steel />
      <Balls at={[[70, 78], [122, 70], [72, 130]]} r={27} colour="#e2dacb" light="#fffdf6" />
      <Katori x={130} y={126} r={30} food="#d9641e" />
      <Coriander at={[[124, 120], [138, 130]]} />
    </>
  )],
  [/medu vada/i, YELLOW, () => (
    <>
      <Steel />
      {([[72, 72], [130, 80], [76, 132]] as const).map(([x, y]) => (
        <g key={y} fill="none">
          <circle cx={x + 3} cy={y + 5} r="18" stroke="#1c0b05" strokeWidth="19" opacity="0.22" />
          <circle cx={x} cy={y} r="18" stroke="#9c4f14" strokeWidth="19" />
          <circle cx={x - 1} cy={y - 2} r="18" stroke="#d58a34" strokeWidth="11" />
        </g>
      ))}
      <Katori x={133} y={136} r={25} food="#fffaf0" />
      <Coriander at={[[133, 135]]} />
    </>
  )],
  [/upma|khichdi/i, LEAF, (random) => (
    <>
      <Bowl food="#efc65a" />
      <path d={strokes(random, scatter(random, 200, 66), 5)} stroke="#fbe6a6" strokeWidth="5" strokeLinecap="round" />
      <Balls at={scatter(random, 14, 58, 16)} r={5} colour="#3f8f3c" light="#6fb84f" />
      <path d={strokes(random, scatter(random, 14, 58, 14), 12)} stroke="#e2571e" strokeWidth="5" strokeLinecap="round" />
      <Coriander at={scatter(random, 6, 48, 22)} />
    </>
  )],
  [/egg biryani/i, PLUM, (random) => (
    <Rice seed={random()} base="#d98a1f" grain="#f4c35a" accent="#d9541e">
      <EggHalf x={76} y={84} turn={-24} />
      <EggHalf x={124} y={92} turn={32} />
      <EggHalf x={96} y={130} turn={80} />
      <Coriander at={scatter(random, 7, 58, 22)} />
    </Rice>
  )],
  [/paneer biryani/i, CHILLI, (random) => (
    <Rice seed={random()} base="#d98a1f" grain="#f4c35a" accent="#d9541e">
      <Chunks at={scatter(random, 7, 46, 30)} size={21} colour="#e8b86a" light="#fff3d6" soft={0.15} />
      <Coriander at={scatter(random, 7, 56, 22)} />
    </Rice>
  )],
  [/veg dum biryani/i, YELLOW, (random) => (
    <Rice seed={random()} base="#cf8a24" grain="#f4c35a" accent="#e2571e">
      <Balls at={scatter(random, 12, 56, 18)} r={5.5} colour="#3f8f3c" light="#6fb84f" />
      <Rings at={scatter(random, 4, 44, 34)} />
      <Coriander at={scatter(random, 9, 56, 20)} />
    </Rice>
  )],
  [/mutton biryani/i, LEAF, (random) => (
    <Rice seed={random()} base="#c9761d" grain="#f0b84e" accent="#b8411a">
      <Chunks at={scatter(random, 7, 46, 32)} size={25} colour="#5b2110" light="#8c3d1d" />
      <Rings at={scatter(random, 3, 48, 40)} />
      <Coriander at={scatter(random, 6, 56, 22)} />
    </Rice>
  )],
  [/chicken biryani|biryani/i, YELLOW, (random) => (
    <Rice seed={random()} base="#d98a1f" grain="#f4c35a" accent="#d9541e">
      <Chunks at={scatter(random, 6, 44, 36)} size={29} colour="#a8441a" light="#d8752f" soft={0.45} />
      <Rings at={scatter(random, 3, 50, 40)} />
      <Coriander at={scatter(random, 7, 56, 22)} />
    </Rice>
  )],
  [/lemon rice/i, SKY, (random) => (
    <Rice seed={random()} base="#eec32c" grain="#ffe36e" accent="#f0c419">
      <Balls at={scatter(random, 10, 56, 20)} r={5} colour="#a5612a" light="#d9954e" />
      <Lemon x={132} y={74} />
      <Coriander at={scatter(random, 7, 50, 22)} />
    </Rice>
  )],
  [/jeera rice/i, CHILLI, (random) => (
    <Rice seed={random()} base="#e8dcc2" grain="#fffaf0" accent="#f6ecd4">
      <path d={strokes(random, scatter(random, 34, 60), 6)} stroke="#7a4a1c" strokeWidth="2.6" strokeLinecap="round" />
      <Coriander at={scatter(random, 8, 52, 24)} />
    </Rice>
  )],
  [/schezwan/i, YELLOW, (random) => (
    <Rice seed={random()} base="#b8371a" grain="#ee8a4a" accent="#d9401e">
      <path d={strokes(random, scatter(random, 22, 58, 14), 12)} stroke="#5aa845" strokeWidth="5" strokeLinecap="round" />
      <path d={strokes(random, scatter(random, 14, 58, 14), 13)} stroke="#c8291b" strokeWidth="5.5" strokeLinecap="round" />
    </Rice>
  )],
  [/fried rice/i, SKY, (random) => (
    <Rice seed={random()} base="#d9a75a" grain="#f6dca2" accent="#ecc070">
      <Chunks at={scatter(random, 10, 54, 20)} size={13} colour="#e9a90f" light="#ffd95c" />
      <path d={strokes(random, scatter(random, 22, 58, 12), 10)} stroke="#5aa845" strokeWidth="5" strokeLinecap="round" />
    </Rice>
  )],
  [/noodles/i, CHILLI, (random) => <Noodles seed={random()} colour="#e0a24a" light="#f7cf86" />],
  [/manchurian/i, LEAF, (random) => (
    <Curry seed={random()} look={{ sauce: "#7a2c10", shine: "#a8481c", colour: "", light: "" }}>
      <Balls at={scatter(random, 8, 48, 31)} r={16} colour="#6b2a0f" light="#b4581f" />
    </Curry>
  )],
  [/kung pao/i, YELLOW, curry({ sauce: "#8c2a12", shine: "#c04a22", colour: "#a4501d", light: "#dd8a3e", size: 22 })],
  [/chilli paneer/i, SKY, curry({ sauce: "#b8321a", shine: "#de5a34", colour: "#d98f3e", light: "#ffe6b8", size: 23, soft: 0.15 })],
  [/chettinad/i, YELLOW, curry({ sauce: "#6e2a12", shine: "#934420", colour: "#8c3d1b", light: "#c06a33", size: 28, soft: 0.45 })],
  [/pav bhaji/i, SKY, (random) => (
    <>
      <Steel />
      <Katori x={78} y={100} r={44} food="#d2491d" />
      <path d="M54 104c8 20 34 24 48 6" fill="none" stroke="#ea7a42" strokeWidth="6" strokeLinecap="round" />
      <rect x="68" y="88" width="17" height="15" rx="3" fill="#ffe27a" transform="rotate(14 76 95)" />
      <Coriander at={[[62, 88], [96, 112], [88, 78]]} />
      {[70, 122].map((y) => (
        <g key={y}>
          <rect x="125" y={y - 17} width="46" height="44" rx="12" fill="#1c0b05" opacity="0.22" />
          <rect x="122" y={y - 22} width="46" height="44" rx="12" fill="#b5651d" />
          <rect x="124" y={y - 21} width="39" height="36" rx="10" fill="#e09a43" />
          <path d={`M132 ${y - 12}h20`} stroke="#f8cd84" strokeWidth="6" strokeLinecap="round" />
        </g>
      ))}
      <Rings at={scatter(random, 1, 1).map(() => [104, 154])} r={8} />
    </>
  )],
  [/vada pav/i, CHILLI, () => (
    <>
      <Steel />
      <Bun x={76} y={82} filling="#efc65a" />
      <Bun x={126} y={122} filling="#efc65a" />
      <path d="M52 136l28 14" stroke="#1c0b05" strokeWidth="9" strokeLinecap="round" opacity="0.2" transform="translate(2 4)" />
      <path d="M52 136l28 14" stroke="#4d9a3f" strokeWidth="9" strokeLinecap="round" />
    </>
  )],
  [/dabeli/i, YELLOW, () => (
    <>
      <Steel />
      <Bun x={80} y={118} filling="#c8291b" />
      <Bun x={124} y={80} filling="#c8291b" />
      <Balls at={[[132, 142], [146, 132], [60, 62], [72, 54]]} r={6} colour="#a5612a" light="#d9954e" />
    </>
  )],
  [/pani puri/i, PINK, () => (
    <>
      <Steel />
      {Array.from({ length: 7 }, (_, i) => {
        const x = round(100 + Math.cos(i * 0.8976) * 55);
        const y = round(100 + Math.sin(i * 0.8976) * 55);
        return (
          <g key={i}>
            <circle cx={x + 2} cy={y + 4} r="20" fill="#1c0b05" opacity="0.22" />
            <circle cx={x} cy={y} r="20" fill="#c07a27" />
            <circle cx={x - 1.5} cy={y - 2} r="17" fill="#edb75c" />
            <circle cx={x} cy={y} r="9.5" fill="#7a4313" />
            <circle cx={x} cy={y + 1} r="7.5" fill="#5f9a35" />
          </g>
        );
      })}
      <Katori x={100} y={100} r={28} food="#6fa52f" />
      <Coriander at={[[94, 96], [108, 104]]} />
    </>
  )],
  [/bhel|chaat/i, PLUM, (random) => (
    <>
      <Bowl food="#c98a35" />
      <Balls at={scatter(random, 46, 62, 11)} r={7} colour="#d9a75a" light="#fbe3ac" />
      <path d={strokes(random, scatter(random, 90, 58), 11)} stroke="#f2b51f" strokeWidth="2.4" strokeLinecap="round" />
      <Tomatoes at={scatter(random, 5, 48, 34)} />
      <Rings at={scatter(random, 4, 50, 34)} r={7} />
      <Coriander at={scatter(random, 10, 56, 20)} />
    </>
  )],
  [/roll/i, LEAF, () => (
    <>
      <Steel />
      <g transform="rotate(-18 100 100)">
        <Wrap y={76} filling="#a8441a" />
        <Wrap y={128} filling="#a8441a" />
      </g>
    </>
  )],
  [/paneer tikka salad/i, CHILLI, (random) => (
    <>
      <Bowl food="#2f7434" />
      <Leaves seed={random()} />
      <Tomatoes at={scatter(random, 6, 52, 32)} />
      <Chunks at={scatter(random, 7, 44, 30)} size={22} colour="#d9641e" light="#ffc487" soft={0.15} grill />
    </>
  )],
  [/quinoa/i, YELLOW, (random) => (
    <>
      <Bowl food="#2f7434" />
      <Leaves seed={random()} />
      <Balls at={scatter(random, 60, 40, 7)} r={4} colour="#d8c190" light="#fbf0cf" />
      <Tomatoes at={scatter(random, 7, 56, 30)} />
    </>
  )],
  [/grilled chicken/i, SKY, (random) => (
    <>
      <Bowl food="#2f7434" />
      <Leaves seed={random()} />
      <Tomatoes at={scatter(random, 5, 56, 36)} />
      <Chunks at={[[82, 82], [112, 90], [88, 114], [120, 122]]} size={30} colour="#a65a22" light="#e0a058" soft={0.4} grill />
      <Lemon x={138} y={74} />
    </>
  )],
  [/rasmalai/i, CHILLI, (random) => (
    <>
      <Bowl food="#fbe7a8" />
      <Balls at={[[76, 80], [126, 86], [92, 130]]} r={25} colour="#ead08a" light="#fffbe9" flecks="#6fa53f" />
      <path d={strokes(random, scatter(random, 16, 60, 14), 6)} stroke="#d9641e" strokeWidth="2" strokeLinecap="round" />
    </>
  )],
  [/custard/i, LEAF, (random) => (
    <>
      <Bowl food="#ffd860" />
      <path d="M52 112c10 32 50 42 78 20" fill="none" stroke="#ffe99a" strokeWidth="9" strokeLinecap="round" />
      <Chunks at={scatter(random, 8, 54, 24)} size={15} colour="#c8291b" light="#ec5a48" />
      <Balls at={scatter(random, 9, 56, 22)} r={8} colour="#4b2350" light="#7d4583" />
      <Chunks at={scatter(random, 6, 50, 26)} size={14} colour="#6fa53f" light="#a9d36f" />
    </>
  )],
  [/chikki/i, SKY, () => (
    <>
      <Steel />
      <Squares colour="#9c5310" light="#d98f2a" nuts="#f8dfae" />
    </>
  )],
  [/gulab jamun/i, PINK, () => (
    <>
      <Bowl food="#d9821e" />
      <path d="M50 118c10 30 54 40 82 14" fill="none" stroke="#f4b352" strokeWidth="8" strokeLinecap="round" />
      <Balls at={[[76, 76], [126, 80], [74, 126], [124, 130]]} r={24} colour="#5b2009" light="#97431a" />
      <path d="M66 66a14 14 0 0 1 9-5M116 70a14 14 0 0 1 9-5M64 116a14 14 0 0 1 9-5M114 120a14 14 0 0 1 9-5" stroke="#eab07c" strokeWidth="4.5" fill="none" strokeLinecap="round" />
    </>
  )],
  [/brownie/i, YELLOW, () => (
    <>
      <Steel />
      <Squares colour="#2e1209" light="#54240f" nuts="#c98d51" />
    </>
  )],
  [/chole bhature/i, CHILLI, (random) => (
    <>
      <Steel r={90} />
      <Flatbread x={76} y={76} r={44} seed={random()} />
      <Katori x={128} y={124} r={37} food="#8a3a14" />
      <g transform="translate(28 24)">
        <Balls at={scatter(random, 15, 25, 11)} r={7} colour="#b8782e" light="#e6b066" />
      </g>
      <Rings at={[[76, 142], [62, 134]]} r={8} />
    </>
  )],
  [/paratha/i, SKY, (random) => (
    <>
      <Steel r={90} />
      <Flatbread x={88} y={90} r={56} seed={random()} />
      <rect x="78" y="78" width="20" height="17" rx="4" fill="#ffe27a" transform="rotate(18 88 86)" />
      <Katori x={142} y={142} r={25} food="#fffaf0" />
      <Coriander at={[[142, 141]]} />
    </>
  )],
  [/dal makhani/i, YELLOW, (random) => (
    <Curry seed={random()} look={{ sauce: "#5a2413", shine: "#7d3a1e", colour: "", light: "", cream: true }}>
      <Balls at={scatter(random, 34, 58, 13)} r={6} colour="#3f170b" light="#6e301a" />
    </Curry>
  )],
  [/rogan josh/i, SKY, curry({ sauce: "#9c1f12", shine: "#c93f26", colour: "#5b1c0e", light: "#8c3a20", size: 29 })],
  [/butter chicken/i, LEAF, curry({ sauce: "#e36a1e", shine: "#f59549", colour: "#b8501a", light: "#e58a45", size: 27, soft: 0.45, cream: true })],
  [/paneer butter/i, PLUM, curry({ sauce: "#e5701f", shine: "#f79c50", colour: "#f0cf96", light: "#fff8e6", size: 24, soft: 0.12, cream: true })],
  [/kadai paneer/i, YELLOW, (random) => (
    <Curry seed={random()} look={{ sauce: "#b8431a", shine: "#dc6a33", colour: "", light: "" }}>
      <path d={strokes(random, scatter(random, 14, 54, 20), 22)} stroke="#4d9a3f" strokeWidth="7" strokeLinecap="round" />
      <Chunks at={scatter(random, 7, 46, 30)} size={23} colour="#f0cf96" light="#fff8e6" soft={0.12} />
    </Curry>
  )],
  [/fish/i, SKY, () => (
    <>
      <Steel r={90} />
      <Fish />
      <Lemon x={138} y={148} />
      <Rings at={[[62, 54], [78, 46]]} r={10} />
      <Coriander at={[[58, 146], [72, 154]]} />
    </>
  )],
  [/crab/i, YELLOW, (random) => (
    <Curry seed={random()} look={{ sauce: "#d9641e", shine: "#f08f45", colour: "", light: "" }}>
      <Crab />
    </Curry>
  )],
  [/prawn/i, PLUM, (random) => (
    <Curry seed={random()} look={{ sauce: "#efa02a", shine: "#fbc763", colour: "", light: "" }}>
      <Prawns at={[[76, 80], [126, 82], [84, 130], [130, 128]]} />
    </Curry>
  )],
  [/./, YELLOW, () => <Thali />],
];

/** A square picture that fills its box and crops like a photo would. */
export function DishArt({ name, className = "" }: { name: string; className?: string }) {
  // Sizes such as "(Large)" are the same dish.
  const dish = name.replace(/ \(.*\)$/, "");
  const [, background, draw] =
    DISHES.find(([match]) => match.test(dish)) ?? DISHES[DISHES.length - 1];
  return (
    <svg
      viewBox="0 0 200 200"
      preserveAspectRatio="xMidYMid slice"
      className={className}
      style={{ background }}
      aria-hidden="true"
      data-art
    >
      <g className="dish">{draw(seeded(dish))}</g>
      <g className="dish-steam" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round">
        {["M70 92c-9-10 8-18-1-31", "M100 86c-10-11 9-20-1-34", "M130 92c-9-10 8-18-1-31"].map((path, i) => (
          <path key={path} d={path} style={nth(i)} />
        ))}
      </g>
    </svg>
  );
}
