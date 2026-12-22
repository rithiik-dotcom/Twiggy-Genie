import { and, count, eq, gt } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db/client";
import { loginFailures, users } from "@/db/schema";
import { HttpError } from "./http";
import { hashPassword, verifyPassword } from "./password";

const MAX_FAILURES = 10;
const FAILURE_WINDOW_MS = 15 * 60 * 1000;

const email = z.string().trim().toLowerCase().max(254).pipe(z.email());

export const signupInput = z.object({
  name: z.string().trim().min(1).max(80),
  email,
  password: z.string().min(8).max(128),
});

export const loginInput = z.object({
  email,
  password: z.string().max(128),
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
