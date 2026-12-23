import { matchesWords } from "./search-words";

type MenuDish = {
  name: string;
  price: number;
  rating: number;
  spice_level: number;
  eta_minutes: number;
};

export const QUICK_FILTERS = {
  "Not spicy": (dish: MenuDish) => dish.spice_level === 0,
  "Under ₹300": (dish: MenuDish) => dish.price <= 300,
  "In 30 minutes": (dish: MenuDish) => dish.eta_minutes <= 30,
  "Rated 4.5 and up": (dish: MenuDish) => dish.rating >= 4.5,
};
export type QuickFilter = keyof typeof QUICK_FILTERS;

/** The filters that would change this menu: some dishes fit and some do not. */
export const usefulFilters = (dishes: MenuDish[]) =>
  (Object.keys(QUICK_FILTERS) as QuickFilter[]).filter(
    (name) => dishes.some(QUICK_FILTERS[name]) && !dishes.every(QUICK_FILTERS[name]),
  );

/** Dishes that match the typed words and every chosen filter. */
export const filterMenu = <Dish extends MenuDish>(
  dishes: Dish[],
  query: string,
  filters: Iterable<QuickFilter>,
) => {
  const chosen = [...filters];
  return dishes.filter(
    (dish) =>
      matchesWords(query, dish.name) && chosen.every((name) => QUICK_FILTERS[name](dish)),
  );
};
