"use client";

import { Bike, House, Store } from "lucide-react";
import { useEffect, useState } from "react";
import { deliveryRoute, rideShare, spotAlong, STREETS, type Spot } from "@/domain/delivery-route";
import { seeded } from "@/domain/seeded";
import { nth } from "./motion/text";
import type { Order } from "./shop";

const TICK_MS = 1000;
/** The whole town is turned a little, so it looks less like a grid. */
const TILT = -6;
const BLOCKS = ["var(--map-block-1)", "var(--map-block-2)", "var(--map-block-3)"];

/** Blocks between the streets: houses, and now and then a park. */
function Town({ seed }: { seed: string }) {
  const random = seeded(`town ${seed}`);
  const blocks = STREETS.x.slice(1).flatMap((right, column) =>
    STREETS.y.slice(1).map((bottom, row) => {
      const x = STREETS.x[column] + 6;
      const y = STREETS.y[row] + 6;
      return { x, y, width: right - 6 - x, height: bottom - 6 - y, park: random() < 0.18, shade: Math.floor(random() * 3) };
    }),
  );
  return (
    <>
      {blocks.map(({ x, y, width, height, park, shade }) => (
        <g key={`${x} ${y}`}>
          <rect x={x} y={y} width={width} height={height} rx="5" fill={park ? "var(--map-park)" : BLOCKS[shade]} />
          {park &&
            [0.25, 0.5, 0.75].map((part, i) => (
              <circle key={part} cx={x + width * part} cy={y + height * (i === 1 ? 0.35 : 0.62)} r="7" fill="var(--map-tree)" />
            ))}
        </g>
      ))}
    </>
  );
}

function Pin({ spot, Icon, className }: { spot: Spot; Icon: typeof House; className: string }) {
  return (
    <g
      style={{ transform: `translate(${spot.x}px, ${spot.y}px) rotate(${-TILT}deg)` }}
      className={className}
    >
      <circle r="14" fill="currentColor" stroke="#fff" strokeWidth="3" />
      <Icon x={-8} y={-8} width={16} height={16} color="#fff" />
    </g>
  );
}

/**
 * A drawing, not a real map: the dataset has no streets and no riders. The
 * rider moves by the same clock as the order status.
 */
export function DeliveryMap({ order, speed }: { order: Order; speed: number }) {
  const [now, setNow] = useState(() => new Date());
  const riding = order.status === "OUT_FOR_DELIVERY";
  useEffect(() => {
    if (!riding) return;
    const timer = setInterval(() => setNow(new Date()), TICK_MS);
    return () => clearInterval(timer);
  }, [riding]);

  const route = deliveryRoute(order.restaurant.id);
  const share = rideShare(order, speed, now);
  const rider = spotAlong(route, share ?? 0);
  const points = route.map(({ x, y }) => `${x},${y}`).join(" ");
  const line = { points, fill: "none", strokeLinejoin: "round", strokeLinecap: "round" } as const;

  return (
    <figure className="mt-6">
      <svg
        viewBox="0 0 400 180"
        className="w-full rounded-2xl bg-paper ring-1 ring-line"
        role="img"
        aria-label={
          share === null
            ? "Drawn map. The rider has not left the restaurant yet"
            : `Drawn map. The rider has done about ${Math.round(share * 10) * 10}% of the way`
        }
      >
        <g transform={`rotate(${TILT} 200 90)`}>
          <Town seed={order.restaurant.id} />
          <polyline {...line} stroke="var(--color-ink)" strokeOpacity="0.35" strokeWidth="3" strokeDasharray="1 7" className={share === null ? undefined : "route-march"} />
          {share !== null && (
            <polyline
              {...line}
              stroke="var(--color-leaf)"
              strokeWidth="5"
              pathLength={1}
              // The gap is longer than the way, so no second dash shows.
              strokeDasharray="1 2"
              style={{ strokeDashoffset: 1 - share, transition: `stroke-dashoffset ${TICK_MS}ms linear` }}
            />
          )}
          {order.status === "PREPARING" && (
            <g className="map-smoke" fill="#fff" stroke="var(--color-line)" transform={`translate(${route[0].x} ${route[0].y - 16}) rotate(${-TILT})`}>
              {[-7, 6, 0].map((x, i) => (
                <circle key={x} cx={x} cy={-4} r={5} style={nth(i)} />
              ))}
            </g>
          )}
          {share !== null && (
            <circle cx={route[route.length - 1].x} cy={route[route.length - 1].y} r="14" className="map-ping" fill="var(--color-leaf)" />
          )}
          <Pin spot={route[0]} Icon={Store} className="text-night" />
          <Pin spot={route[route.length - 1]} Icon={House} className="text-leaf-fill" />
          {share !== null && (
            <g
              style={{
                transform: `translate(${rider.x}px, ${rider.y}px) rotate(${-TILT}deg)`,
                transition: `transform ${TICK_MS}ms linear`,
              }}
            >
              <circle r="17" fill="var(--brand)" stroke="#fff" strokeWidth="3" />
              <g className="rider-bob">
                <Bike x={-10} y={-10} width={20} height={20} color="var(--deep)" />
              </g>
            </g>
          )}
        </g>
      </svg>
      <figcaption className="mt-2 text-base text-muted">
        {share === null && "The rider leaves when your food is ready. "}
        Demo map: the streets and the rider are simulated.
      </figcaption>
    </figure>
  );
}
