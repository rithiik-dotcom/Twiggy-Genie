import { z } from "zod";
import { ADDRESS_LABELS } from "./addresses";
import { DIETS, normalizeAllergens } from "./food";
import { CITY_CENTRES, distanceKm, parseCity, type City } from "./geo";

const MAX_KM_FROM_CENTRE = 40;

export const dietInput = z
  .string()
  .transform((value) => value.trim().toLowerCase())
  .pipe(z.enum(DIETS));

export const cityInput = z.string().transform((value, ctx) => {
  const parsed = parseCity(value);
  if (!parsed) {
    ctx.addIssue({ code: "custom", message: "Twiggy does not deliver here yet" });
    return z.NEVER;
  }
  return parsed;
});

const allergenNames = z.array(z.string().max(50)).max(30);
/** Rejects names we have no dish data for, instead of ignoring them. */
export const knownAllergens = allergenNames.transform((names, ctx) => {
  const { known, unknown } = normalizeAllergens(names);
  if (unknown.length > 0) {
    ctx.addIssue({
      code: "custom",
      message: `No dish data for: ${unknown.join(", ")}`,
    });
    return z.NEVER;
  }
  return known;
});

const budget = z.number().int().positive().max(100_000).nullish();

const place = {
  city: cityInput,
  address: z.string().trim().min(5).max(300),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
};
type Place = { city: City; address: string; lat?: number; lng?: number };

/** Without an exact location, the city centre is the delivery point. */
function withPoint<Input extends Place>(input: Input, ctx: z.RefinementCtx) {
  const { lat, lng, ...rest } = input;
  const centre = CITY_CENTRES[rest.city];
  if ((lat === undefined) !== (lng === undefined)) {
    ctx.addIssue({
      code: "custom",
      path: ["lat"],
      message: "Send both lat and lng, or neither",
    });
    return z.NEVER;
  }
  const point = lat !== undefined && lng !== undefined ? { lat, lng } : centre;
  if (distanceKm(point, centre) > MAX_KM_FROM_CENTRE) {
    ctx.addIssue({
      code: "custom",
      path: ["lat"],
      message: `This location is not in ${rest.city}`,
    });
    return z.NEVER;
  }
  return { ...rest, ...point };
}

export const labelInput = z.enum(ADDRESS_LABELS);
export const addressInput = z.object(place).transform(withPoint);

/** What a person can save. */
export const profileInput = z
  .object({
    diet: dietInput,
    allergens: knownAllergens,
    budget: budget.transform((value) => value ?? null),
    ...place,
  })
  .transform(withPoint);

/**
 * The contest's /api/eval/token contract. An allergen we have no data for is
 * kept on the profile and reported, never dropped.
 */
export const evalProfileInput = z
  .object({
    diet: dietInput,
    city: cityInput,
    allergens: allergenNames.default([]).transform(normalizeAllergens),
    budget,
  })
  .transform(({ allergens, budget, ...rest }) => ({
    unknownAllergens: allergens.unknown,
    profile: {
      ...rest,
      ...CITY_CENTRES[rest.city],
      allergens: [...allergens.known, ...allergens.unknown],
      budget: budget ?? null,
      address: `Test address, ${rest.city}`,
    },
  }));
