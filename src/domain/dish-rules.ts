import type { Diet } from "./food";

export type DishFacts = {
  name: string;
  vegType: "veg" | "egg" | "nonveg";
  jainFriendly: boolean;
  allergens: string[];
};

export type FoodRules = { diet: Diet; allergens: string[] };

export type DishProblem = {
  code: "allergen_conflict" | "diet_conflict";
  message: string;
};

const DIET_ALLOWS: Record<Diet, (dish: DishFacts) => boolean> = {
  veg: (dish) => dish.vegType === "veg",
  jain: (dish) => dish.vegType === "veg" && dish.jainFriendly,
  eggetarian: (dish) => dish.vegType !== "nonveg",
  nonveg: () => true,
};

/**
 * The one place that decides whether a person may eat a dish. Search, menus,
 * carts and orders all call it, so no prompt can talk its way around it.
 */
export function dishProblem(
  dish: DishFacts,
  { diet, allergens }: FoodRules,
): DishProblem | null {
  const clash = dish.allergens.filter((allergen) =>
    allergens.includes(allergen),
  );
  if (clash.length > 0) {
    return {
      code: "allergen_conflict",
      message: `${dish.name} contains ${clash.join(" and ")}, which is on your allergy list`,
    };
  }
  if (!DIET_ALLOWS[diet](dish)) {
    return {
      code: "diet_conflict",
      message: `${dish.name} does not fit a ${diet} diet`,
    };
  }
  return null;
}
