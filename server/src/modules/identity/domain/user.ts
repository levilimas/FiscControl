import { isCommonPassword } from './common-password';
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

/** "ana.souza1" e "anasouza" viram a mesma coisa. */
const withoutDecoration = (text: string) =>
  text.replace(/[^a-z0-9]/g, '').replace(/\d+$/, '');

/** Só para senha nova: quem já tem uma senha fraca continua entrando. */
export function assertValidPassword(password: string, email: string): void {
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
  const owner = normalizeEmail(email);
  const typed = normalizeEmail(password);
  const name = withoutDecoration(owner.split('@')[0]);
  if (typed === owner || (name && withoutDecoration(typed) === name)) {
    throw new InvalidPasswordError('A senha não pode ser o seu e-mail');
  }
  if (isCommonPassword(password)) {
    throw new InvalidPasswordError(
      'Essa senha é fácil de adivinhar. Escolha outra, como uma frase curta',
    );
  }
}
