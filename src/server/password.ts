import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

// OWASP-recommended scrypt settings (32 MB of memory per hash).
const PARAMS = { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const KEY_LENGTH = 32;

function derive(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, KEY_LENGTH, PARAMS, (error, key) =>
      error ? reject(error) : resolve(key),
    );
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt);
  return `scrypt$${salt.toString("base64")}$${key.toString("base64")}`;
}

/**
 * With no stored hash (unknown email) this does the same work and returns
 * false, so response time does not reveal which emails have accounts.
 */
export async function verifyPassword(
  password: string,
  stored: string | null | undefined,
): Promise<boolean> {
  const [, salt, key] = stored?.split("$") ?? [];
  const expected = key ? Buffer.from(key, "base64") : Buffer.alloc(KEY_LENGTH);
  const actual = await derive(password, Buffer.from(salt ?? "", "base64"));
  return timingSafeEqual(actual, expected) && Boolean(stored);
}
