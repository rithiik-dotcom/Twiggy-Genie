import { and, eq } from "drizzle-orm";
import type { z } from "zod";
import { getDb, type Db } from "@/db/client";
import { profiles, savedAddresses } from "@/db/schema";
import { ADDRESS_LABELS, type AddressLabel } from "@/domain/addresses";
import type { addressInput, profileInput } from "@/domain/profile";
import { lockUser } from "./carts";
import { HttpError } from "./http";
import { getProfile, profileColumns, type Profile } from "./profiles";

type Place = Pick<Profile, "address" | "city" | "lat" | "lng">;

const placeOf = ({ address, city, lat, lng }: Place): Place => ({ address, city, lat, lng });
const samePlace = (a: Place, b: Place) =>
  a.address === b.address && a.city === b.city && a.lat === b.lat && a.lng === b.lng;

async function load(db: Db, userId: string) {
  const [saved, profile] = await Promise.all([
    db.select().from(savedAddresses).where(eq(savedAddresses.userId, userId)),
    getProfile(userId, db),
  ]);
  // Before this feature there was only the address on the profile.
  const all: (Place & { label: AddressLabel })[] =
    saved.length === 0 && profile ? [{ label: "home", ...placeOf(profile) }] : saved;
  const inUse = profile && all.find((place) => samePlace(place, profile))?.label;
  return { all, inUse: inUse ?? null };
}

export async function listAddresses(userId: string, db: Db = getDb()) {
  const { all, inUse } = await load(db, userId);
  return ADDRESS_LABELS.flatMap((label) => {
    const place = all.find((one) => one.label === label);
    return place
      ? [{ label, address: place.address, city: place.city, in_use: label === inUse }]
      : [];
  });
}

const put = (tx: Db, userId: string, label: AddressLabel, place: Place) =>
  tx
    .insert(savedAddresses)
    .values({ userId, label, ...placeOf(place) })
    .onConflictDoUpdate({
      target: [savedAddresses.userId, savedAddresses.label],
      set: placeOf(place),
    });

const deliverTo = (tx: Db, userId: string, place: Place) =>
  tx
    .update(profiles)
    .set({ ...placeOf(place), updatedAt: new Date() })
    .where(eq(profiles.userId, userId));

/** One change at a time, with an address from before this feature saved first. */
async function change(
  userId: string,
  work: (tx: Db, state: Awaited<ReturnType<typeof load>>) => Promise<unknown>,
) {
  return getDb().transaction(async (tx) => {
    await lockUser(tx, userId);
    const state = await load(tx, userId);
    for (const place of state.all) await put(tx, userId, place.label, place);
    await work(tx, state);
    return listAddresses(userId, tx);
  });
}

/** Changing the address in use also changes where the next order goes. */
export const saveAddress = (
  userId: string,
  label: AddressLabel,
  place: z.output<typeof addressInput>,
) =>
  change(userId, async (tx, { inUse }) => {
    await put(tx, userId, label, place);
    if (label === inUse) await deliverTo(tx, userId, place);
  });

export const pickAddress = (userId: string, label: AddressLabel) =>
  change(userId, async (tx, { all }) => {
    const place = all.find((one) => one.label === label);
    if (!place) throw new HttpError(404, "address_not_found", "No such address");
    await deliverTo(tx, userId, place);
  });

export const deleteAddress = (userId: string, label: AddressLabel) =>
  change(userId, async (tx, { inUse }) => {
    if (label === inUse) {
      throw new HttpError(
        409,
        "address_in_use",
        "Your orders go to this address. Pick another one first",
      );
    }
    await tx
      .delete(savedAddresses)
      .where(and(eq(savedAddresses.userId, userId), eq(savedAddresses.label, label)));
  });

/** Lives here because the profile's address is also one of the saved ones. */
export async function saveProfile(
  userId: string,
  input: z.output<typeof profileInput>,
): Promise<Profile> {
  return getDb().transaction(async (tx) => {
    await lockUser(tx, userId);
    const { inUse } = await load(tx, userId);
    await put(tx, userId, inUse ?? "home", input);
    const [profile] = await tx
      .insert(profiles)
      .values({ userId, ...input })
      .onConflictDoUpdate({
        target: profiles.userId,
        set: { ...input, updatedAt: new Date() },
      })
      .returning(profileColumns);
    return profile;
  });
}
