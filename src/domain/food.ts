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

/** Other words for each allergen, in the singular. */
const ALLERGEN_WORDS: Record<Allergen, string[]> = {
  dairy: ["milk", "lactose", "doodh", "ghee", "butter", "cheese", "paneer", "curd", "dahi", "cream", "yogurt", "yoghurt", "casein", "whey", "khoya"],
  egg: ["anda", "albumin"],
  gluten: ["wheat", "maida", "atta", "rava", "suji", "sooji", "semolina", "barley", "rye", "coeliac", "celiac"],
  peanut: ["groundnut", "moongphali", "mungfali"],
  shellfish: ["prawn", "shrimp", "crab", "lobster", "crustacean", "jhinga"],
  soy: ["soya", "soybean", "tofu"],
  tree_nut: ["treenut", "cashew", "kaju", "almond", "badam", "walnut", "akhrot", "pistachio", "pista", "hazelnut", "pecan"],
};

/** Words that cover more than one allergen, so take the safe reading. */
const BROAD_WORDS: Record<string, string[]> = {
  nut: ["peanut", "tree_nut"],
  dry_fruit: ["tree_nut"],
  seafood: ["shellfish", "fish"],
  sea_food: ["shellfish", "fish"],
  shell_fish: ["shellfish"],
};

const MEANINGS = new Map<string, string[]>([
  ...ALLERGENS.map((name): [string, string[]] => [name, [name]]),
  ...Object.entries(ALLERGEN_WORDS).flatMap(([name, others]) =>
    others.map((word): [string, string[]] => [word, [name]]),
  ),
  ...Object.entries(BROAD_WORDS),
]);

/** "Peanut allergy", "dairy products" and "egg whites" name one thing each. */
const FILLER =
  /^(allerg(y|ies|ic|en)|intoleran(t|ce)|sensitiv(e|ity)|products?|free|sauce|whites?|yolks?|oil|to|no|and|or|all|any)$/;

export const singular = (word: string) =>
  word.length > 3 ? word.replace(/s$/, "") : word;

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
    const all = raw.toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);
    const useful = all.filter((word) => !FILLER.test(word)).map(singular);
    const words = useful.length > 0 ? useful : all;
    if (words.length === 0) continue;
    const phrase = words.join("_");
    // "Fish and eggs" is two things. "Black pepper" is one that we do not know.
    const names =
      MEANINGS.get(phrase) ??
      (words.some((word) => MEANINGS.has(word))
        ? words.flatMap((word) => MEANINGS.get(word) ?? [word])
        : [phrase]);
    for (const name of names) {
      const allergen = ALLERGENS.find((candidate) => candidate === name);
      if (allergen) known.add(allergen);
      else unknown.add(name);
    }
  }
  return { known: [...known].sort(), unknown: [...unknown].sort() };
}
