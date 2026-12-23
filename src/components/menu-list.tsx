"use client";

import { useState } from "react";
import { groupBySize } from "@/domain/dish-name";
import type { getMenu } from "@/server/catalogue";
import { DishArt } from "./art/dish-art";
import { Dialog } from "./dialog";
import { allergenName, Rating, Spice, VegMark } from "./food-marks";
import { Quantity } from "./quantity";
import { useShop } from "./shop";

type Dish = Awaited<ReturnType<typeof getMenu>>["dishes"][number];
type Group = ReturnType<typeof groupBySize<Dish>>[number];

const contains = (dishes: Dish[]) => {
  const all = [...new Set(dishes.flatMap((dish) => dish.allergens))];
  return all.length > 0 ? `Contains ${all.map(allergenName).join(", ")}` : null;
};

function range(values: number[], unit: (text: string) => string) {
  const low = Math.min(...values);
  const high = Math.max(...values);
  return unit(low === high ? `${low}` : `${low} to ${high}`);
}

function DishRow({ group, canOrder }: { group: Group; canOrder: boolean }) {
  const { cart } = useShop();
  const [choosing, setChoosing] = useState(false);
  const { base, choices } = group;
  const [first] = choices;
  const single = choices.length === 1;
  const blocked = first.not_for_you !== null;
  const inCart = choices.reduce(
    (sum, { id }) => sum + (cart?.items.find((item) => item.dish_id === id)?.quantity ?? 0),
    0,
  );
  const allergens = contains(choices);

  return (
    <li className="flex gap-4 border-b border-line py-5">
      <div className="min-w-0 flex-1 leading-snug">
        <div className="flex items-start gap-2">
          <span className="mt-1">
            <VegMark type={first.veg_type} />
          </span>
          <h3 className="text-lg leading-snug font-bold">{single ? first.name : base}</h3>
        </div>
        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-semibold tabular-nums">
            {range(choices.map((dish) => dish.price), (text) => `₹${text}`)}
          </span>
          <Rating value={Math.max(...choices.map((dish) => dish.rating))} />
          {single && <Spice level={first.spice_level} />}
        </p>
        <p className="mt-1 text-base text-muted">
          {range(choices.map((dish) => dish.eta_minutes), (text) => `${text} min`)}
          {allergens && `. ${allergens}`}
        </p>
        {blocked && <p className="mt-1 text-base text-chilli">{first.not_for_you}</p>}
      </div>
      <div className="flex w-28 shrink-0 flex-col items-center">
        <DishArt name={base} className={`size-28 rounded-2xl ${blocked ? "opacity-60 grayscale" : ""}`} />
        {!blocked && single && canOrder && (
          <div className="-mt-5">
            <Quantity dishId={first.id} name={first.name} />
          </div>
        )}
        {!blocked && !single && (
          <button
            type="button"
            onClick={() => setChoosing(true)}
            aria-label={`Choose ${base}, ${choices.length} choices`}
            className={`-mt-5 h-11 w-28 rounded-xl border border-chilli/50 pt-0.5 font-bold transition-colors hover:bg-chilli hover:text-white ${inCart > 0 ? "bg-chilli text-white" : "bg-white text-chilli"}`}
          >
            {inCart > 0 ? `${inCart} in cart` : `${choices.length} choices`}
          </button>
        )}
      </div>

      {choosing && (
        <Dialog title={base} onClose={() => setChoosing(false)}>
          {allergens && <p className="-mt-2 mb-2 text-base text-muted">{allergens}</p>}
          <ul className="divide-y divide-line">
            {choices.map((dish) => (
              <li key={dish.id} className="flex items-center gap-4 py-3">
                <div className="min-w-0 flex-1 leading-snug">
                  <p className="flex flex-wrap items-center gap-x-3">
                    <span className="font-bold">{dish.size}</span>
                    <span className="font-semibold tabular-nums">₹{dish.price}</span>
                  </p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-base text-muted">
                    <span>{dish.eta_minutes} min</span>
                    <Rating value={dish.rating} />
                    {dish.spice_level > 0 ? <Spice level={dish.spice_level} /> : <span>Not spicy</span>}
                  </p>
                </div>
                {canOrder && (
                  <Quantity dishId={dish.id} name={`${dish.name}, ₹${dish.price}, ${dish.eta_minutes} minutes`} />
                )}
              </li>
            ))}
          </ul>
          <button type="button" className="button mt-4 w-full" onClick={() => setChoosing(false)}>
            Done
          </button>
        </Dialog>
      )}
    </li>
  );
}

/** Dishes that come in several sizes show once, with the sizes behind a tap. */
export function MenuList({ dishes, canOrder }: { dishes: Dish[]; canOrder: boolean }) {
  return (
    <ul className="xl:grid xl:grid-cols-2 xl:gap-x-10">
      {groupBySize(dishes).map((group) => (
        <DishRow key={group.base} group={group} canOrder={canOrder} />
      ))}
    </ul>
  );
}
