export const DIETS = ["veg", "jain", "eggetarian", "nonveg"] as const;
export type Diet = (typeof DIETS)[number];

export const DIET_NAMES: Record<Diet, string> = {
  veg: "Vegetarian",
  jain: "Jain",
  eggetarian: "Eggetarian",
  nonveg: "Non-vegetarian",
};

export const VEG_TYPES = ["veg", "egg", "nonveg"] as const;

export const CUISINES = [
  "Biryani",
  "Chinese",
  "Desserts",
  "Healthy",
  "North Indian",
  "Seafood",
  "South Indian",
  "Street Food",
] as const;

/** Every allergen that appears on a dish in the dataset. */
export const ALLERGENS = [
  "dairy",
  "egg",
  "gluten",
  "peanut",
  "shellfish",
  "soy",
  "tree_nut",
] as const;
export type Allergen = (typeof ALLERGENS)[number];

const ALLERGEN_ALIASES: Record<string, Allergen[]> = {
  milk: ["dairy"],
  lactose: ["dairy"],
  eggs: ["egg"],
  wheat: ["gluten"],
  peanuts: ["peanut"],
  groundnut: ["peanut"],
  groundnuts: ["peanut"],
  prawn: ["shellfish"],
  prawns: ["shellfish"],
  shrimp: ["shellfish"],
  crab: ["shellfish"],
  soya: ["soy"],
  soybean: ["soy"],
  tree_nuts: ["tree_nut"],
  treenut: ["tree_nut"],
  treenuts: ["tree_nut"],
  cashew: ["tree_nut"],
  cashews: ["tree_nut"],
  almond: ["tree_nut"],
  almonds: ["tree_nut"],
  // "Nuts" is ambiguous, so take the safe reading and avoid both kinds.
  nut: ["peanut", "tree_nut"],
  nuts: ["peanut", "tree_nut"],
};

/**
 * Maps free-form allergen names onto the names dishes use. Names we have no
 * dish data for come back in `unknown`, so callers can never drop one silently.
 */
export function normalizeAllergens(input: string[]): {
  known: Allergen[];
  unknown: string[];
} {
  const known = new Set<Allergen>();
  const unknown = new Set<string>();
  for (const raw of input) {
    const key = raw.trim().toLowerCase().replace(/[\s-]+/g, "_");
    if (!key) continue;
    const exact = ALLERGENS.find((allergen) => allergen === key);
    if (exact) known.add(exact);
    else if (Object.hasOwn(ALLERGEN_ALIASES, key))
      ALLERGEN_ALIASES[key].forEach((allergen) => known.add(allergen));
    else unknown.add(key);
  }
  return { known: [...known].sort(), unknown: [...unknown].sort() };
}
