export const SESSION_REPOSITORY = Symbol('SessionRepository');

export interface NewRefreshToken {
  hash: string;
  expiresAt: Date;
}

export interface SessionRepository {
  create(userId: string, token: NewRefreshToken): Promise<void>;
  /**
   * Troca o token de forma atômica. Devolve o dono da sessão, ou null se o
   * token não pode ser usado. Reuso de um token já trocado, passada a
   * tolerância, revoga a sessão.
   */
  rotate(
    currentHash: string,
    next: NewRefreshToken,
    now: Date,
  ): Promise<{ userId: string } | null>;
  revokeByTokenHash(hash: string, now: Date): Promise<void>;
}
