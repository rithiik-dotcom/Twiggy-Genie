"use client";

import { useParams } from "next/navigation";
import { ViewTransition } from "react";
import { DishArt } from "./art/dish-art";
import { Page } from "./motion/page";

/** The dish on the card that was tapped, so the loading screen can show it. */
let tapped: { restaurant: string; dish: string } | null = null;
export const rememberDish = (restaurant: string, dish: string) => {
  tapped = { restaurant, dish };
};

const HERO = "h-32 w-full rounded-3xl sm:h-44";

/** The same picture on a restaurant's card and on its menu, so it can grow. */
export function RestaurantArt({ id, dish, className = HERO }: { id: string; dish: string; className?: string }) {
  return (
    <ViewTransition name={`restaurant-${id}`} share="dish-morph" default="none">
      <DishArt name={dish} className={className} />
    </ViewTransition>
  );
}

/** Keeps the picture in place while the dishes are still coming. */
export function MenuLoading() {
  const { id } = useParams<{ id: string }>();
  return (
    <Page>
      <main className="min-h-0 flex-1 overflow-hidden" role="status" aria-label="Loading the menu">
        <div className="mx-auto max-w-4xl px-4 py-4 lg:px-8">
          <div className="h-11" />
          {tapped?.restaurant === id ? (
            <RestaurantArt id={id} dish={tapped.dish} />
          ) : (
            <div className={`skeleton ${HERO}`} />
          )}
          <div className="skeleton mt-5 h-10 w-72" />
          <div className="skeleton mt-8 h-12" />
          {[0, 1, 2].map((i) => (
            <div key={i} className="mt-6 flex justify-between">
              <div className="skeleton h-20 w-1/2" />
              <div className="skeleton size-28" />
            </div>
          ))}
        </div>
      </main>
    </Page>
  );
}
