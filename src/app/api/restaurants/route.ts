import { NextResponse } from "next/server";
import { requireUser } from "@/server/auth";
import { searchInput, searchRestaurants } from "@/server/catalogue";
import { route } from "@/server/http";

const NUMBERS = new Set([
  "max_price",
  "min_rating",
  "max_eta_minutes",
  "min_spice",
  "max_spice",
  "limit",
]);

/** Query strings are all text, so turn them into the types search expects. */
function parseFilters(params: URLSearchParams) {
  return Object.fromEntries(
    [...params]
      .filter(([, value]) => value !== "")
      .map(([key, value]) => {
        if (NUMBERS.has(key)) return [key, Number(value)];
        if (key === "exclude_allergens") return [key, value.split(",")];
        return [key, value];
      }),
  );
}

export const GET = route(async (request) => {
  const user = await requireUser(request);
  const filters = searchInput.parse(parseFilters(request.nextUrl.searchParams));
  return NextResponse.json(await searchRestaurants(user.id, filters));
});
