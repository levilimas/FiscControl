export const PASSWORD_HASHER = Symbol('PasswordHasher');
export const TOKEN_ISSUER = Symbol('TokenIssuer');
export const CLOCK = Symbol('Clock');

export interface PasswordHasher {
  hash(password: string): Promise<string>;
  /** Com hash null, gasta o mesmo tempo e devolve false. */
  verify(password: string, hash: string | null): Promise<boolean>;
}

export interface TokenIssuer {
  accessToken(userId: string): Promise<string>;
  refreshToken(): { token: string; hash: string };
  hashRefreshToken(token: string): string;
}

export interface Clock {
  now(): Date;
}
