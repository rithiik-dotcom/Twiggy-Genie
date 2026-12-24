"use client";

import { Search } from "lucide-react";
import { useDeferredValue, useState, ViewTransition } from "react";
import { groupBySize } from "@/domain/dish-name";
import { filterMenu, usefulFilters, type QuickFilter } from "@/domain/menu-filter";
import type { getMenu } from "@/server/catalogue";
import { DishArt } from "./art/dish-art";
import { Dialog } from "./dialog";
import { allergenName, Rating, Spice, VegMark } from "./food-marks";
import { nth } from "./motion/text";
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

function DishRow({ group, canOrder, place }: { group: Group; canOrder: boolean; place: number }) {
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
    <li data-dish className="rise-in group flex gap-4 border-b border-line py-5" style={nth(Math.min(place, 8) + 4)}>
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
            className={`-mt-5 h-11 w-28 rounded-xl border border-action-text/50 pt-0.5 font-bold transition-colors hover:bg-action hover:text-white ${inCart > 0 ? "bg-action text-white" : "bg-paper text-action-text"}`}
          >
            {inCart > 0 ? `${inCart} in cart` : `${choices.length} choices`}
          </button>
        )}
      </div>

      {choosing && (
        <Dialog title={base} onClose={() => setChoosing(false)}>
          {allergens && <p className="-mt-2 mb-2 text-base text-muted">{allergens}</p>}
          <ul className="divide-y divide-line">
            {choices.map((dish, i) => (
              <li key={dish.id} className="rise-in flex items-center gap-4 py-3" style={nth(i)}>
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

const count = (dishes: Dish[]) => {
  const { length } = groupBySize(dishes);
  return `${length} ${length === 1 ? "dish" : "dishes"}`;
};

/** Dishes that come in several sizes show once, with the sizes behind a tap. */
function DishList({ dishes, canOrder }: { dishes: Dish[]; canOrder: boolean }) {
  return (
    <ul className="xl:grid xl:grid-cols-2 xl:gap-x-10">
      {groupBySize(dishes).map((group, i) => (
        // Rows glide to their new places when a filter changes the list.
        <ViewTransition key={group.base} default="menu-row">
          <DishRow group={group} canOrder={canOrder} place={i} />
        </ViewTransition>
      ))}
    </ul>
  );
}

/** A whole menu with its search. Dishes the user cannot have come last. */
export function Menu({ dishes, canOrder }: { dishes: Dish[]; canOrder: boolean }) {
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<ReadonlySet<QuickFilter>>(new Set());
  const forYou = dishes.filter((dish) => !dish.not_for_you);
  // Deferred, so typing stays quick and the list may move behind it.
  const wanted = useDeferredValue(query);
  const chosen = useDeferredValue(filters);
  const shown = filterMenu(dishes, wanted, chosen);
  const yours = shown.filter((dish) => !dish.not_for_you);
  const others = shown.filter((dish) => dish.not_for_you);
  const searching = wanted.trim() !== "" || chosen.size > 0;

  function toggle(name: QuickFilter) {
    const next = new Set(filters);
    if (!next.delete(name)) next.add(name);
    setFilters(next);
  }

  return (
    <>
      <div className="mt-6" role="search">
        <div className="relative">
          <Search className="pointer-events-none absolute top-3 left-4 size-5 text-muted" aria-hidden="true" />
          <input
            type="search"
            className="field mt-0 pl-12"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            maxLength={100}
            aria-label="Search this menu"
            placeholder="Search this menu"
          />
        </div>
        <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 py-1 lg:mx-0 lg:flex-wrap lg:px-0" role="group" aria-label="Quick filters">
          {usefulFilters(forYou).map((name, i) => (
            <label key={name} className="choice deal-in relative shrink-0" style={nth(i + 3)}>
              <input type="checkbox" className="sr-only" checked={filters.has(name)} onChange={() => toggle(name)} />
              {name}
            </label>
          ))}
        </div>
      </div>

      <h2 className="mt-6 text-2xl" role="status">
        {forYou.length === 0
          ? "Nothing here fits your diet and allergies"
          : yours.length > 0
            ? `${searching ? `${groupBySize(yours).length} of ` : ""}${count(forYou)} you can eat`
            : "No dish you can eat matches that"}
      </h2>
      {searching && yours.length === 0 && (
        <button
          type="button"
          className="button-secondary mt-4"
          onClick={() => {
            setQuery("");
            setFilters(new Set());
          }}
        >
          Show the whole menu
        </button>
      )}
      <DishList dishes={yours} canOrder={canOrder} />

      {others.length > 0 && (
        <details className="mt-8">
          <summary className="min-h-11 text-lg font-bold">{count(others)} not for you</summary>
          <DishList dishes={others} canOrder={canOrder} />
        </details>
      )}
    </>
  );
}
