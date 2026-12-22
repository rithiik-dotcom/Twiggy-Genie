import { cookies } from "next/headers";
import { findUserByToken, SESSION_COOKIE } from "./auth";

/** The logged-in user, for server-rendered pages. */
export async function getPageUser() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return token ? findUserByToken(token, "session") : undefined;
}
