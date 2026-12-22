import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import type { NextRequest, NextResponse } from "next/server";
import { getDb, type Db } from "@/db/client";
import { authTokens, users } from "@/db/schema";
import { HttpError } from "./http";

export const SESSION_COOKIE = "twiggy_session";

const DAY_MS = 24 * 60 * 60 * 1000;
const LIFETIME_MS = { session: 7 * DAY_MS, mcp: 30 * DAY_MS };

type TokenKind = keyof typeof LIFETIME_MS;
export type AuthUser = { id: string; name: string; email: string | null };

const hashToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");

/** Returns the token once. The database only ever holds its hash. */
export async function issueToken(db: Db, userId: string, kind: TokenKind) {
  const token = `twg_${randomBytes(32).toString("base64url")}`;
  const expiresAt = new Date(Date.now() + LIFETIME_MS[kind]);
  await db
    .insert(authTokens)
    .values({ tokenHash: hashToken(token), userId, kind, expiresAt });
  return { token, expiresAt };
}

export async function findUserByToken(
  token: string,
  kind: TokenKind,
): Promise<AuthUser | undefined> {
  const [user] = await getDb()
    .select({ id: users.id, name: users.name, email: users.email })
    .from(authTokens)
    .innerJoin(users, eq(users.id, authTokens.userId))
    .where(
      and(
        eq(authTokens.tokenHash, hashToken(token)),
        eq(authTokens.kind, kind),
        gt(authTokens.expiresAt, new Date()),
      ),
    );
  return user;
}

/** A bearer token (MCP clients) or the session cookie (the web app). */
export async function requireUser(request: NextRequest): Promise<AuthUser> {
  const header = request.headers.get("authorization");
  const cookie = request.cookies.get(SESSION_COOKIE)?.value;

  let user: AuthUser | undefined;
  if (header !== null) {
    // A bad bearer token must fail, never fall back to someone's cookie.
    const token = /^Bearer (\S+)$/i.exec(header)?.[1];
    if (token) user = await findUserByToken(token, "mcp");
  } else if (cookie) {
    user = await findUserByToken(cookie, "session");
  }
  if (!user) throw new HttpError(401, "unauthorized", "Please log in");
  return user;
}

export async function startSession(response: NextResponse, userId: string) {
  const { token, expiresAt } = await issueToken(getDb(), userId, "session");
  response.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
  return response;
}

export async function endSession(request: NextRequest, response: NextResponse) {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (token) {
    await getDb()
      .delete(authTokens)
      .where(eq(authTokens.tokenHash, hashToken(token)));
  }
  response.cookies.delete(SESSION_COOKIE);
  return response;
}
