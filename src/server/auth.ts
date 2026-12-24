import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import type { NextRequest, NextResponse } from "next/server";
import { getDb, type Db } from "@/db/client";
import { authTokens, users } from "@/db/schema";
import { HttpError } from "./http";
import { countWebRequest } from "./limits";

export const SESSION_COOKIE = "twiggy_session";

const DAY_MS = 24 * 60 * 60 * 1000;
const LIFETIME_MS = { session: 7 * DAY_MS, mcp: 30 * DAY_MS };

type TokenKind = keyof typeof LIFETIME_MS;
export type AuthUser = { id: string; name: string; email: string | null };

export const hashToken = (token: string) =>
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

const bearerToken = (header: string) => /^Bearer (\S+)$/i.exec(header)?.[1];

/** MCP only accepts bearer tokens, so a web page cannot use your cookie on it. */
export async function findBearerUser(request: Request) {
  const token = bearerToken(request.headers.get("authorization") ?? "");
  return token ? findUserByToken(token, "mcp") : undefined;
}

/** When the current personal token stops working, or null if there is none. */
export async function mcpTokenExpiry(userId: string) {
  const [token] = await getDb()
    .select({ expiresAt: authTokens.expiresAt })
    .from(authTokens)
    .where(
      and(
        eq(authTokens.userId, userId),
        eq(authTokens.kind, "mcp"),
        gt(authTokens.expiresAt, new Date()),
      ),
    );
  return token?.expiresAt ?? null;
}

/** Makes a new personal MCP token and cancels the old ones. */
export async function replaceMcpToken(userId: string) {
  return getDb().transaction(async (tx) => {
    await tx
      .delete(authTokens)
      .where(and(eq(authTokens.userId, userId), eq(authTokens.kind, "mcp")));
    return issueToken(tx, userId, "mcp");
  });
}

/** A bearer token (MCP clients) or the session cookie (the web app). */
export async function requireUser(request: NextRequest): Promise<AuthUser> {
  const cookie = request.cookies.get(SESSION_COOKIE)?.value;

  let user: AuthUser | undefined;
  if (request.headers.has("authorization")) {
    // A bad bearer token must fail, never fall back to someone's cookie.
    user = await findBearerUser(request);
  } else if (cookie) {
    user = await findUserByToken(cookie, "session");
  }
  if (!user) throw new HttpError(401, "unauthorized", "Please log in");
  await countWebRequest(user.id);
  return user;
}

/** The account in this browser, for pages that work without one too. */
export async function findSessionUser(request: NextRequest) {
  const cookie = request.cookies.get(SESSION_COOKIE)?.value;
  return cookie ? findUserByToken(cookie, "session") : undefined;
}

/**
 * Only the person in the browser, for changes to the account itself. The token
 * of an AI assistant can order food, but it can never do these.
 */
export async function requireSession(request: NextRequest): Promise<AuthUser> {
  if (request.headers.has("authorization")) {
    throw new HttpError(403, "login_required", "Only you can do this, from the website");
  }
  return requireUser(request);
}

/** Logs out every browser and disconnects every assistant. */
export const endAllAccess = (userId: string, db: Db = getDb()) =>
  db.delete(authTokens).where(eq(authTokens.userId, userId));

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
