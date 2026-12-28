import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scryptAsync = promisify(scrypt);

const SCRYPT_KEYLEN = 64;
const ARGON2_PARAMS = { algorithm: "argon2id", memoryCost: 19456, timeCost: 2 } as const;

export const hashPassword = async (password: string): Promise<string> => {
  if (typeof Bun !== "undefined") {
    return Bun.password.hash(password, ARGON2_PARAMS);
  }
  const salt = randomBytes(16).toString("hex");
  const derived = (await scryptAsync(password, salt, SCRYPT_KEYLEN)) as Buffer;
  return `scrypt:${salt}:${derived.toString("hex")}`;
};

export const verifyPassword = async (password: string, storedHash: string): Promise<boolean> => {
  try {
    if (storedHash.startsWith("scrypt:")) {
      const [, salt, expectedHex] = storedHash.split(":");
      if (!salt || !expectedHex) return false;
      const expected = Buffer.from(expectedHex, "hex");
      const derived = (await scryptAsync(password, salt, SCRYPT_KEYLEN)) as Buffer;
      return expected.length === derived.length && timingSafeEqual(expected, derived);
    }
    if (typeof Bun !== "undefined") {
      return await Bun.password.verify(password, storedHash);
    }
    return false;
  } catch {
    return false;
  }
};

let dummyHashPromise: Promise<string> | null = null;

export const verifyDummyPassword = async (password: string): Promise<void> => {
  dummyHashPromise ??= hashPassword("timing-safe-placeholder-password-not-a-real-account");
  const dummyHash = await dummyHashPromise;
  await verifyPassword(password, dummyHash);
};
