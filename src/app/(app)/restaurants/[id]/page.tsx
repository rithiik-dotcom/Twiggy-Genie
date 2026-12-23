import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DishArt } from "@/components/art/dish-art";
import { CartPanel } from "@/components/cart-panel";
import { allergenName, Rating, Spice, VegMark } from "@/components/food-marks";
import { Quantity } from "@/components/quantity";
import { getMenu } from "@/server/catalogue";
import { HttpError } from "@/server/http";
import { requirePageProfile } from "@/server/page-user";

export const metadata: Metadata = { title: "Menu" };

type Dish = Awaited<ReturnType<typeof getMenu>>["dishes"][number];

function DishRow({ dish, canOrder }: { dish: Dish; canOrder: boolean }) {
  return (
    <li className="flex gap-4 border-b border-line py-5">
      <div className="min-w-0 flex-1 leading-snug">
        <div className="flex items-start gap-2">
          <span className="mt-1">
            <VegMark type={dish.veg_type} />
          </span>
          <h3 className="text-lg leading-snug font-bold">{dish.name}</h3>
        </div>
        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-semibold tabular-nums">₹{dish.price}</span>
          <Rating value={dish.rating} />
          <Spice level={dish.spice_level} />
        </p>
        <p className="mt-1 text-base text-muted">
          {dish.eta_minutes} min
          {dish.allergens.length > 0 && `. Contains ${dish.allergens.map(allergenName).join(", ")}`}
        </p>
        {dish.not_for_you && <p className="mt-1 text-base text-chilli">{dish.not_for_you}</p>}
      </div>
      <div className="flex w-28 shrink-0 flex-col items-center">
        <DishArt name={dish.name} className={`size-28 rounded-2xl ${dish.not_for_you ? "opacity-60 grayscale" : ""}`} />
        {canOrder && !dish.not_for_you && (
          <div className="-mt-5">
            <Quantity dishId={dish.id} name={dish.name} />
          </div>
        )}
      </div>
    </li>
  );
}

export default async function MenuPage({ params }: PageProps<"/restaurants/[id]">) {
  const { user, profile } = await requirePageProfile();
  const { id } = await params;
  const menu = await getMenu(user.id, id).catch((error) => {
    if (error instanceof HttpError && error.status === 404) notFound();
    throw error;
  });
  const { restaurant, delivers_to_you } = menu;
  const canOrder = restaurant.is_open && delivers_to_you;
  const byRating = menu.dishes.toSorted((a, b) => b.rating - a.rating);
  const yours = byRating.filter((dish) => !dish.not_for_you);
  const others = byRating.filter((dish) => dish.not_for_you);

  return (
    <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
      <main className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-4xl px-4 py-4 lg:px-8">
          <Link href="/restaurants" className="button-quiet">
            <ArrowLeft className="size-4" aria-hidden="true" /> All restaurants
          </Link>
          <h1 className="mt-2 text-4xl leading-tight">{restaurant.name}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-x-4 text-muted">
            <span className="text-ink">
              <Rating value={restaurant.rating} />
            </span>
            <span>{restaurant.cuisine}</span>
            <span>Hours {restaurant.open_hours}</span>
          </p>
          {!canOrder && (
            <p className="mt-4 rounded-xl bg-turmeric-soft px-4 pt-3 pb-2 font-semibold">
              {delivers_to_you
                ? "Closed right now, so you can look but not order."
                : `This restaurant is in ${restaurant.city} and does not deliver to ${profile.city}.`}
            </p>
          )}

          <h2 className="mt-8 text-2xl">
            {yours.length > 0 ? `${yours.length} dishes you can eat` : "Nothing here fits your diet and allergies"}
          </h2>
          <ul className="xl:grid xl:grid-cols-2 xl:gap-x-10">
            {yours.map((dish) => (
              <DishRow key={dish.id} dish={dish} canOrder={canOrder} />
            ))}
          </ul>

          {others.length > 0 && (
            <details className="mt-8">
              <summary className="min-h-11 text-lg font-bold">
                {others.length} {others.length === 1 ? "dish" : "dishes"} not for you
              </summary>
              <ul className="xl:grid xl:grid-cols-2 xl:gap-x-10">
                {others.map((dish) => (
                  <DishRow key={dish.id} dish={dish} canOrder={canOrder} />
                ))}
              </ul>
            </details>
          )}
        </div>
      </main>
      <CartPanel />
    </div>
  );
}
