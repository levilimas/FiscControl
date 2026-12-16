import { InvalidPasswordError } from './errors';

export interface User {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  createdAt: Date;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export const MIN_PASSWORD_LENGTH = 8;
/** bcrypt ignora tudo depois de 72 bytes. */
export const MAX_PASSWORD_BYTES = 72;

export function assertValidPassword(password: string): void {
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new InvalidPasswordError(
      `A senha precisa de pelo menos ${MIN_PASSWORD_LENGTH} caracteres`,
    );
  }
  if (Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_BYTES) {
    throw new InvalidPasswordError(
      `A senha pode ter no máximo ${MAX_PASSWORD_BYTES} bytes`,
    );
  }
}
