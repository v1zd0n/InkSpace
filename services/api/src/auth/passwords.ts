import { hash, verify } from '@node-rs/argon2';

// The defaults of @node-rs/argon2 are argon2id with 19 MiB of memory, 2 passes and 1 lane:
// the minimum OWASP recommends. Every hash gets its own random salt.

/** The hash to store for a new password (a PHC string that starts with `$argon2id$`). */
export function hashPassword(password: string): Promise<string> {
  return hash(password);
}

let dummyHash: Promise<string> | undefined;

/**
 * Whether the password matches the stored hash. Without a hash (unknown email) it still
 * checks against a dummy hash, so both cases take the same time and nobody can find out
 * which emails have an account by measuring the answer.
 */
export async function verifyPassword(
  storedHash: string | null,
  password: string,
): Promise<boolean> {
  if (storedHash === null) {
    dummyHash ??= hashPassword('dummy password for unknown accounts');
    await verify(await dummyHash, password);
    return false;
  }
  try {
    return await verify(storedHash, password);
  } catch {
    // A damaged hash in the database never logs anyone in.
    return false;
  }
}
