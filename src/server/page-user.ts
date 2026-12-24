import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { findUserByToken, hashToken, SESSION_COOKIE } from "./auth";
import { GROUP_COOKIE, type Visitor } from "./groups";
import { getProfile } from "./profiles";

/** The logged-in user, for server-rendered pages. Looked up once per request. */
export const getPageUser = cache(async () => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return token ? findUserByToken(token, "session") : undefined;
});

/** Who is looking at a group order, which friends open without an account. */
export async function getPageVisitor(): Promise<Visitor> {
  const secret = (await cookies()).get(GROUP_COOKIE)?.value;
  const user = await getPageUser();
  return { userId: user?.id, browserHash: secret && hashToken(secret) };
}

export const getPageProfile = cache((userId: string) => getProfile(userId));

/** For pages that only make sense once food rules and an address are known. */
export async function requirePageProfile() {
  const user = await getPageUser();
  if (!user) redirect("/login");
  const profile = await getPageProfile(user.id);
  if (!profile) redirect("/profile");
  return { user, profile };
}
