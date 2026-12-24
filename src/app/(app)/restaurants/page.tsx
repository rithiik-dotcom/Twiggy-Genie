import { Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { DishArt } from "@/components/art/dish-art";
import { Genie } from "@/components/art/genie";
import { CartPanel } from "@/components/cart-panel";
import { FestivalBanner } from "@/components/festival-banner";
import { RestaurantCardLink } from "@/components/restaurant-card-link";
import { RestaurantArt } from "@/components/menu-hero";
import { Page } from "@/components/motion/page";
import { nth, Words } from "@/components/motion/text";
import { Rating } from "@/components/food-marks";
import { splitSize } from "@/domain/dish-name";
import { CUISINES } from "@/domain/food";
import { celebrationOn } from "@/domain/festivals";
import { searchInput, searchRestaurants } from "@/server/catalogue";
import { requirePageProfile } from "@/server/page-user";
import { celebrationDishes, MEAL_TITLES, mealTime, suggestDishes } from "@/server/suggestions";

export const metadata: Metadata = { title: "Restaurants" };

const CUISINE_DISHES: Record<(typeof CUISINES)[number], string> = {
  Biryani: "Hyderabadi Chicken Biryani",
  Chinese: "Veg Hakka Noodles",
  Desserts: "Gulab Jamun",
  Healthy: "Quinoa Salad",
  "North Indian": "Paneer Butter Masala",
  Seafood: "Prawn Curry",
  "South Indian": "Masala Dosa",
  "Street Food": "Pani Puri",
};

const SORTS = { rating: "Top rated", eta: "Fastest", price: "Cheapest" } as const;

/** Unknown or broken values in the address are ignored, not shown as errors. */
function readFilters(params: Record<string, string | string[] | undefined>) {
  const text = (key: string) => {
    const value = params[key];
    return typeof value === "string" && value.trim() ? value.trim() : undefined;
  };
  const cuisine = CUISINES.find((name) => name === text("cuisine"));
  const sort = (Object.keys(SORTS) as (keyof typeof SORTS)[]).find((key) => key === text("sort"));
  return {
    q: text("q")?.slice(0, 100),
    cuisine,
    sort,
    under: text("under") === "300" ? "300" : undefined,
    fast: text("fast") === "30" ? "30" : undefined,
  };
}

type Filters = ReturnType<typeof readFilters>;

function linkTo(filters: Filters, change: Partial<Filters>) {
  const query = new URLSearchParams(
    Object.entries({ ...filters, ...change }).filter(
      (entry): entry is [string, string] => entry[1] !== undefined,
    ),
  );
  return query.size > 0 ? `/restaurants?${query}` : "/restaurants";
}

function Toggle({ href, on, children }: { href: string; on: boolean; children: string }) {
  return (
    <Link
      href={href}
      aria-current={on ? "true" : undefined}
      className="inline-flex min-h-11 shrink-0 items-center rounded-xl border border-edge bg-paper px-4 pt-0.5 font-medium hover:border-ink aria-[current=true]:border-ink aria-[current=true]:bg-night aria-[current=true]:text-white"
    >
      {children}
    </Link>
  );
}

export default async function RestaurantsPage({ searchParams }: PageProps<"/restaurants">) {
  const { user, profile } = await requirePageProfile();
  const params = await searchParams;
  const filters = readFilters(params);
  const search = (input: object) =>
    searchRestaurants(user.id, searchInput.parse({ limit: 20, ...input }));
  const now = new Date();
  // Ideas are for someone who has not started looking for something yet.
  const looking = Object.values(filters).some((value) => value !== undefined);
  const today = celebrationOn(now, typeof params.festival === "string" ? params.festival : undefined);
  const [ideas, all, result] = await Promise.all([
    looking ? [] : suggestDishes(user.id, profile, now),
    search({}),
    search({
      query: filters.q,
      cuisine: filters.cuisine,
      sort: filters.sort,
      max_price: filters.under && Number(filters.under),
      max_eta_minutes: filters.fast && Number(filters.fast),
    }),
  ]);
  const festive = looking
    ? null
    : await celebrationDishes(profile, today.dishes, ideas.map(({ dish }) => dish));
  const cuisines = CUISINES.filter((name) =>
    all.restaurants.some(({ cuisine }) => cuisine === name),
  );

  return (
    <Page>
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <main className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto max-w-5xl px-4 py-6 lg:px-8">
            <h1 className="text-3xl leading-tight sm:text-4xl"><Words text={`Open now in ${profile.city}`} /></h1>
            <form action="/restaurants" className="mt-4 flex gap-2">
              {(["cuisine", "sort", "under", "fast"] as const).map((key) =>
                filters[key] ? <input key={key} type="hidden" name={key} value={filters[key]} /> : null,
              )}
              <input
                key={filters.q}
                id="search"
                className="field mt-0"
                type="search"
                name="q"
                defaultValue={filters.q}
                maxLength={100}
                aria-label="Search dishes and restaurants"
                placeholder="Search dishes and restaurants"
              />
              <button className="button" aria-label="Search">
                <Search className="size-5" />
              </button>
            </form>

            {festive && <FestivalBanner celebration={{ ...today, dishes: festive }} className="mt-5" />}

            {ideas.length > 0 && (
              <section className="mt-5">
                <h2 className="text-xl">{MEAL_TITLES[mealTime(now).meal]}</h2>
                <ul className="-mx-4 mt-2 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-wrap lg:px-0">
                  {ideas.map(({ dish }, i) => (
                    <li key={dish} className="deal-in group shrink-0" style={nth(i + 1)}>
                      <Link href={linkTo(filters, { q: splitSize(dish).base })} className="choice gap-2.5 py-1.5 pl-1.5">
                        <DishArt name={dish} className="size-10 rounded-lg" />
                        <span className="pt-0.5">{splitSize(dish).base}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <nav aria-label="Cuisines" className="-mx-4 mt-5 flex gap-4 overflow-x-auto px-4 pb-1 lg:mx-0 lg:px-0">
              {cuisines.map((name, i) => (
                <Link
                  key={name}
                  href={linkTo(filters, { cuisine: filters.cuisine === name ? undefined : name })}
                  aria-current={filters.cuisine === name ? "true" : undefined}
                  style={nth(i + 2)}
                  className="deal-in group w-20 shrink-0 p-1 text-center text-base leading-tight font-medium aria-[current=true]:font-bold"
                >
                  <DishArt
                    name={CUISINE_DISHES[name]}
                    className="mx-auto mb-2 size-[4.500rem] rounded-full outline-offset-2 group-hover:outline-2 group-hover:outline-ink/30 group-aria-[current=true]:outline-3 group-aria-[current=true]:outline-action-text"
                  />
                  {name}
                </Link>
              ))}
            </nav>

            <div className="-mx-4 mt-5 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:px-0" role="group" aria-label="Filters">
              {(Object.keys(SORTS) as (keyof typeof SORTS)[]).map((sort) => (
                <Toggle key={sort} on={(filters.sort ?? "rating") === sort} href={linkTo(filters, { sort: sort === "rating" ? undefined : sort })}>
                  {SORTS[sort]}
                </Toggle>
              ))}
              <Toggle on={Boolean(filters.fast)} href={linkTo(filters, { fast: filters.fast ? undefined : "30" })}>
                In 30 minutes
              </Toggle>
              <Toggle on={Boolean(filters.under)} href={linkTo(filters, { under: filters.under ? undefined : "300" })}>
                Under ₹300
              </Toggle>
            </div>

            {result.restaurants.length > 0 ? (
              <ul key={JSON.stringify(filters)} className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {result.restaurants.map((restaurant, i) => {
                  const fastest = Math.min(...restaurant.dishes.map((dish) => dish.eta_minutes));
                  return (
                    <li key={restaurant.id} className="rise-in min-w-0" style={nth(Math.min(i, 8) + 2)}>
                      <RestaurantCardLink id={restaurant.id} dish={restaurant.dishes[0].name}>
                        <RestaurantArt id={restaurant.id} dish={restaurant.dishes[0].name} className="h-40 w-full" />
                        <div className="p-4 leading-snug">
                          <div className="flex items-start justify-between gap-3">
                            <h2 className="text-xl leading-tight">{restaurant.name}</h2>
                            <Rating value={restaurant.rating} />
                          </div>
                          <p className="mt-1 text-base text-muted">
                            {restaurant.cuisine}, from {fastest} min
                          </p>
                          <p className="mt-2 truncate text-base">
                            {restaurant.dishes.slice(0, 2).map((dish) => dish.name).join(", ")}
                          </p>
                          <p className="mt-1 text-base font-semibold text-leaf">
                            {restaurant.matching_dishes} {restaurant.matching_dishes === 1 ? "choice" : "choices"} you can eat
                          </p>
                        </div>
                      </RestaurantCardLink>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="rise-in mt-10 text-center">
                <Genie mood="lost" className="mx-auto mb-4 w-32" />
                <h2 className="text-2xl">Nothing fits that right now</h2>
                <p className="mx-auto mt-1 max-w-md text-muted">{result.no_match_reason?.replace("the user's", "your")}.</p>
                <Link href="/restaurants" className="button-secondary mt-5">
                  Show everything open
                </Link>
              </div>
            )}
            {result.closed_restaurants.length > 0 && result.restaurants.length > 0 && (
              <p className="mt-6 text-muted">
                Closed right now: {result.closed_restaurants.map(({ name }) => name).join(", ")}
              </p>
            )}
          </div>
        </main>
        <CartPanel />
      </div>
    </Page>
  );
}
