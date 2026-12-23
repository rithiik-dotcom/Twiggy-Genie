"use client";

import type { DynamicToolUIPart } from "ai";
import Link from "next/link";
import { DishArt } from "./art/dish-art";
import { Bill } from "./bill";
import { nth } from "./motion/text";
import { CancelOrder, OrderProgress } from "./order-progress";
import { Quantity } from "./quantity";
import { useShop } from "./shop";
import { outputOf, type ToolOutputs } from "./tool-trace";

const MAX_DISHES = 6;

type Offer = {
  id: string;
  name: string;
  price: number;
  eta: number;
  restaurant: { id?: string; name: string };
};

/** Two per restaurant, so one long menu does not hide the others. */
function searchOffers(search: ToolOutputs["search_restaurants"]): Offer[] {
  if (search.restaurants.length === 0) {
    return search.alternatives.map((dish) => ({
      id: dish.dish_id,
      name: dish.name,
      price: dish.price,
      eta: dish.eta_minutes,
      restaurant: { name: dish.restaurant },
    }));
  }
  const perRestaurant = search.restaurants.length === 1 ? MAX_DISHES : 2;
  return search.restaurants.flatMap(({ id, name, dishes }) =>
    dishes.slice(0, perRestaurant).map((dish) => ({
      id: dish.id,
      name: dish.name,
      price: dish.price,
      eta: dish.eta_minutes,
      restaurant: { id, name },
    })),
  );
}

function menuOffers({ restaurant, dishes }: ToolOutputs["get_menu"]): Offer[] {
  return dishes
    .filter((dish) => !dish.not_for_you)
    .sort((a, b) => b.rating - a.rating)
    .map((dish) => ({
      id: dish.id,
      name: dish.name,
      price: dish.price,
      eta: dish.eta_minutes,
      restaurant,
    }));
}

function DishCards({ offers, reply }: { offers: Offer[]; reply: string }) {
  // Dishes that Genie names in the reply come first.
  const named = ({ name }: Offer) => (reply.includes(name) ? 0 : 1);
  const shown = offers.toSorted((a, b) => named(a) - named(b)).slice(0, MAX_DISHES);
  return (
    <ul className="-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:scroll-px-0 sm:px-0" aria-label="Dishes">
      {shown.map((offer, i) => (
        <li key={offer.id} data-dish style={nth(i)} className="card deal-in group flex w-48 shrink-0 snap-start flex-col overflow-hidden">
          <DishArt name={offer.name} className="h-28 w-full" />
          <div className="flex flex-1 flex-col p-3 text-base leading-snug">
            <p className="font-semibold">{offer.name}</p>
            <p className="mt-0.5 text-muted">
              {offer.restaurant.id ? (
                <Link href={`/restaurants/${offer.restaurant.id}`} className="underline-offset-2 hover:underline">
                  {offer.restaurant.name}
                </Link>
              ) : (
                offer.restaurant.name
              )}
              , {offer.eta} min
            </p>
            <div className="mt-auto flex items-center justify-between pt-3">
              <span className="font-bold tabular-nums">₹{offer.price}</span>
              <Quantity dishId={offer.id} name={offer.name} />
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

function OrderCard({ order }: { order: ToolOutputs["place_order"] }) {
  const { orders } = useShop();
  // The chat keeps the status from when it was asked. The shop has today's.
  const live = orders?.find(({ order_id }) => order_id === order.order_id);
  if (!live) return null;
  return (
    <div className="card rise-in max-w-md p-4">
      <OrderProgress order={live} />
      <p className="mt-3 text-base text-muted">
        {live.items.map((item) => `${item.quantity} × ${item.name}`).join(", ")} from{" "}
        {live.restaurant.name}, ₹{live.total}
      </p>
      <CancelOrder order={live} />
    </div>
  );
}

/** Shows the last useful result of a reply as something to look at and tap. */
export function MessageCards({ calls, reply }: { calls: DynamicToolUIPart[]; reply: string }) {
  const last = calls.at(-1);

  const preview = outputOf(last, "preview_order");
  if (preview) {
    return (
      <div className="card rise-in max-w-md overflow-hidden">
        <p className="bg-turmeric px-4 pt-3 pb-2 font-bold">{preview.restaurant?.name}</p>
        <div className="p-4">
          <Bill {...preview} />
        </div>
      </div>
    );
  }
  const order = outputOf(last, "place_order", "track_order", "cancel_order");
  if (order) return <OrderCard order={order} />;

  const search = outputOf(last, "search_restaurants");
  const menu = outputOf(last, "get_menu");
  const offers = search ? searchOffers(search) : menu ? menuOffers(menu) : [];
  return offers.length > 0 ? <DishCards offers={offers} reply={reply} /> : null;
}
