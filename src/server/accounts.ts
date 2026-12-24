import { and, count, eq, gt } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db/client";
import { loginFailures, users } from "@/db/schema";
import { endAllAccess, type AuthUser } from "./auth";
import { HttpError } from "./http";
import { hashPassword, verifyPassword } from "./password";

const MAX_FAILURES = 10;
const FAILURE_WINDOW_MS = 15 * 60 * 1000;

const email = z.string().trim().toLowerCase().max(254).pipe(z.email());

const newPassword = z.string().min(8).max(128);
const currentPassword = z.string().max(128);

export const nameInput = z.object({ name: z.string().trim().min(1).max(80) });

export const signupInput = nameInput.extend({ email, password: newPassword });

export const changePasswordInput = z.object({
  current_password: currentPassword,
  new_password: newPassword,
});

/** Guests have no password, so there is nothing to ask them for. */
export const deleteAccountInput = z.object({ password: currentPassword.default("") });

export const loginInput = z.object({
  email,
  password: currentPassword,
});

export async function createAccount(input: z.output<typeof signupInput>) {
  const [user] = await getDb()
    .insert(users)
    .values({
      name: input.name,
      email: input.email,
      passwordHash: await hashPassword(input.password),
    })
    .onConflictDoNothing({ target: users.email })
    .returning({ id: users.id, name: users.name, email: users.email });
  if (!user) {
    throw new HttpError(409, "email_taken", "This email already has an account");
  }
  return user;
}

export async function checkLogin(input: z.output<typeof loginInput>) {
  const db = getDb();
  const recentFailures = and(
    eq(loginFailures.email, input.email),
    gt(loginFailures.createdAt, new Date(Date.now() - FAILURE_WINDOW_MS)),
  );
  const [failures] = await db
    .select({ total: count() })
    .from(loginFailures)
    .where(recentFailures);
  if (failures.total >= MAX_FAILURES) {
    throw new HttpError(
      429,
      "too_many_attempts",
      "Too many failed logins. Try again in 15 minutes",
    );
  }

  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.email, input.email));
  if (!(await verifyPassword(input.password, user?.passwordHash))) {
    await db.insert(loginFailures).values({ email: input.email });
    throw new HttpError(401, "bad_login", "Wrong email or password");
  }

  await db.delete(loginFailures).where(eq(loginFailures.email, input.email));
  return { id: user.id, name: user.name, email: user.email };
}

/** Asks again for the password, with the same lockout as logging in. */
async function confirmPassword({ email }: AuthUser, password: string) {
  if (email === null) return;
  try {
    await checkLogin({ email, password });
  } catch (error) {
    if (error instanceof HttpError && error.code === "bad_login") {
      throw new HttpError(403, "wrong_password", "That is not your current password");
    }
    throw error;
  }
}

export async function renameUser(userId: string, { name }: z.output<typeof nameInput>) {
  await getDb().update(users).set({ name }).where(eq(users.id, userId));
  return { name };
}

/** Whoever knew the old password loses access everywhere. */
export async function changePassword(
  user: AuthUser,
  input: z.output<typeof changePasswordInput>,
) {
  if (user.email === null) {
    throw new HttpError(409, "no_password", "The demo has no password");
  }
  await confirmPassword(user, input.current_password);
  const passwordHash = await hashPassword(input.new_password);
  await getDb().transaction(async (tx) => {
    await tx.update(users).set({ passwordHash }).where(eq(users.id, user.id));
    await endAllAccess(user.id, tx);
  });
}

/** The profile, addresses, cart, orders and tokens go with the user's row. */
export async function deleteAccount(
  user: AuthUser,
  { password }: z.output<typeof deleteAccountInput>,
) {
  await confirmPassword(user, password);
  await getDb().delete(users).where(eq(users.id, user.id));
}
