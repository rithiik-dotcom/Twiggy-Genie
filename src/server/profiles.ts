import { eq } from "drizzle-orm";
import type { z } from "zod";
import { getDb, type Db } from "@/db/client";
import { profiles, users } from "@/db/schema";
import type { evalProfileInput, profileInput } from "@/domain/profile";
import { issueToken } from "./auth";
import { HttpError } from "./http";

export type Profile = Omit<typeof profiles.$inferSelect, "userId" | "updatedAt">;

const profileColumns = {
  diet: profiles.diet,
  allergens: profiles.allergens,
  budget: profiles.budget,
  address: profiles.address,
  city: profiles.city,
  lat: profiles.lat,
  lng: profiles.lng,
};

export async function getProfile(
  userId: string,
  db: Db = getDb(),
): Promise<Profile | null> {
  const [profile] = await db
    .select(profileColumns)
    .from(profiles)
    .where(eq(profiles.userId, userId));
  return profile ?? null;
}

/** Food rules cannot be applied without a profile, so ordering needs one. */
export async function requireProfile(userId: string, db: Db = getDb()) {
  const profile = await getProfile(userId, db);
  if (!profile) {
    throw new HttpError(
      409,
      "profile_required",
      "Save your diet, allergies and address first",
    );
  }
  return profile;
}

export async function saveProfile(
  userId: string,
  input: z.output<typeof profileInput>,
): Promise<Profile> {
  const [profile] = await getDb()
    .insert(profiles)
    .values({ userId, ...input })
    .onConflictDoUpdate({
      target: profiles.userId,
      set: { ...input, updatedAt: new Date() },
    })
    .returning(profileColumns);
  return profile;
}

/** A fresh, isolated user for one automated test run. */
export async function createEvalUser(
  profile: z.output<typeof evalProfileInput>["profile"],
) {
  return getDb().transaction(async (tx) => {
    const [user] = await tx
      .insert(users)
      .values({ name: "Eval user", isTest: true })
      .returning({ id: users.id });
    await tx.insert(profiles).values({ userId: user.id, ...profile });
    return issueToken(tx, user.id, "mcp");
  });
}
