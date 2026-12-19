import { createHash } from 'node:crypto';
import * as argon2 from 'argon2';

const ARGON2_PREFIX = '$argon2';

export const isArgon2Hash = (value: string) => value?.startsWith(ARGON2_PREFIX);

export const needsRehash = (stored: string) => !isArgon2Hash(stored);

export const hashPassword = (plain: string) => argon2.hash(plain, { type: argon2.argon2id });

export const verifyPassword = async (stored: string, presented: string) => {
  if (isArgon2Hash(stored)) {
    return argon2.verify(stored, presented);
  }
  return stored === sha256Hex(presented);
};

export const sha256Hex = (value: string) => createHash('sha256').update(value).digest('hex');
