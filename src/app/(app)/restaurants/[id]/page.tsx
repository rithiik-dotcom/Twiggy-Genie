import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CartPanel } from "@/components/cart-panel";
import { Rating } from "@/components/food-marks";
import { MenuList } from "@/components/menu-list";
import { groupBySize } from "@/domain/dish-name";
import { getMenu } from "@/server/catalogue";
import { HttpError } from "@/server/http";
import { requirePageProfile } from "@/server/page-user";

export const metadata: Metadata = { title: "Menu" };

const plural = (count: number, one: string, many: string) =>
  `${count} ${count === 1 ? one : many}`;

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
            {yours.length > 0
              ? `${plural(groupBySize(yours).length, "dish", "dishes")} you can eat`
              : "Nothing here fits your diet and allergies"}
          </h2>
          <MenuList dishes={yours} canOrder={canOrder} />

          {others.length > 0 && (
            <details className="mt-8">
              <summary className="min-h-11 text-lg font-bold">
                {plural(groupBySize(others).length, "dish", "dishes")} not for you
              </summary>
              <MenuList dishes={others} canOrder={canOrder} />
            </details>
          )}
        </div>
      </main>
      <CartPanel />
    </div>
  );
}
