const SIZES = ["Regular", "Large", "Combo", "Special"];
const SIZE = new RegExp(` \\((${SIZES.join("|")})\\)$`);

/** "Fish Fry (Coastal) (Large)" is the dish "Fish Fry (Coastal)", size "Large". */
export function splitSize(name: string) {
  const size = SIZE.exec(name)?.[1] ?? null;
  return { base: name.replace(SIZE, ""), size };
}

/**
 * Groups the rows of a menu that are one dish in different sizes. Groups keep
 * the order of the list. The choices inside go by size and then by price.
 */
export function groupBySize<Dish extends { name: string; price: number }>(dishes: Dish[]) {
  const groups = new Map<string, { base: string; choices: (Dish & { size: string })[] }>();
  for (const dish of dishes) {
    const { base, size } = splitSize(dish.name);
    const group = groups.get(base) ?? { base, choices: [] };
    group.choices.push({ ...dish, size: size ?? "Standard" });
    groups.set(base, group);
  }
  const order = (size: string) => SIZES.indexOf(size);
  for (const { choices } of groups.values()) {
    choices.sort((a, b) => order(a.size) - order(b.size) || a.price - b.price);
  }
  return [...groups.values()];
}
