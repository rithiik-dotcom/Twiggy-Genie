import { readFile } from "node:fs/promises";
import path from "node:path";
import { getTableColumns, sql } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import { z } from "zod";
import { ALLERGENS, CUISINES, VEG_TYPES } from "../domain/food";
import { CITIES } from "../domain/geo";
import type { Db } from "./client";
import { dishes, restaurants } from "./schema";

const restaurantRow = z
  .strictObject({
    id: z.string().regex(/^R\d{3}$/),
    name: z.string().min(1),
    city: z.enum(CITIES),
    cuisine: z.enum(CUISINES),
    description: z.string(),
    lat: z.number(),
    lng: z.number(),
    rating: z.number().min(0).max(5),
    open_hours: z.string().regex(/^\d{2}:\d{2}-\d{2}:\d{2}$/),
    is_open: z.boolean(),
    price_band: z.number().int().min(1).max(4),
  })
  .transform(({ open_hours, is_open, price_band, ...rest }) => ({
    ...rest,
    openHours: open_hours,
    isOpen: is_open,
    priceBand: price_band,
  }));

const dishRow = z
  .strictObject({
    id: z.string().regex(/^D\d{4}$/),
    restaurant_id: z.string(),
    name: z.string().min(1),
    veg_type: z.enum(VEG_TYPES),
    jain_friendly: z.boolean(),
    // The dataset README says 1 to 5, but 430 dishes use 0 (not spicy).
    spice_level: z.number().int().min(0).max(5),
    // An allergen we do not know must stop the import, not slip through.
    allergens: z.array(z.enum(ALLERGENS)),
    price: z.number().int().positive(),
    prep_minutes: z.number().int().positive(),
    rating: z.number().min(0).max(5),
  })
  .transform(
    ({ restaurant_id, veg_type, jain_friendly, spice_level, prep_minutes, ...rest }) => ({
      ...rest,
      restaurantId: restaurant_id,
      vegType: veg_type,
      jainFriendly: jain_friendly,
      spiceLevel: spice_level,
      prepMinutes: prep_minutes,
    }),
  );

const BATCH_SIZE = 500;

/** On conflict, overwrite every column with the incoming row. */
function overwriteAll(table: PgTable) {
  return Object.fromEntries(
    Object.entries(getTableColumns(table)).map(([key, column]) => [
      key,
      sql.raw(`excluded."${column.name}"`),
    ]),
  );
}

async function readRows<T extends z.ZodType>(file: string, row: T) {
  const text = await readFile(path.join(process.cwd(), "data", file), "utf8");
  return z.array(row).parse(JSON.parse(text));
}

/** Safe to run again: rows are matched by id and updated in place. */
export async function seed(db: Db) {
  const restaurantRows = await readRows("restaurants.json", restaurantRow);
  const dishRows = await readRows("dishes.json", dishRow);

  await db.transaction(async (tx) => {
    await tx
      .insert(restaurants)
      .values(restaurantRows)
      .onConflictDoUpdate({
        target: restaurants.id,
        set: overwriteAll(restaurants),
      });
    for (let i = 0; i < dishRows.length; i += BATCH_SIZE) {
      await tx
        .insert(dishes)
        .values(dishRows.slice(i, i + BATCH_SIZE))
        .onConflictDoUpdate({ target: dishes.id, set: overwriteAll(dishes) });
    }
  });

  return { restaurants: restaurantRows.length, dishes: dishRows.length };
}
