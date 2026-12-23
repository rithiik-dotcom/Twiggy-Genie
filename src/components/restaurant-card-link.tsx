"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { rememberDish } from "./menu-hero";
import { FORWARD } from "./motion/page";

/** A whole card that opens the menu. It lifts a little under the pointer. */
export function RestaurantCardLink({ id, dish, children }: { id: string; dish: string; children: ReactNode }) {
  return (
    <Link
      href={`/restaurants/${id}`}
      transitionTypes={FORWARD}
      onClick={() => rememberDish(id, dish)}
      className="card group block overflow-hidden transition-[transform,border-color,box-shadow] duration-300 hover:-translate-y-1.5 hover:border-ink/50 hover:shadow-card active:scale-[0.98]"
    >
      {children}
    </Link>
  );
}
