export const SESSION_REPOSITORY = Symbol('SessionRepository');

export interface NewRefreshToken {
  hash: string;
  expiresAt: Date;
}

export interface SessionRepository {
  /**
   * Abre a sessão só se passwordHash ainda for o do usuário; senão devolve
   * false. Sem isso, um login em andamento com a senha antiga abriria uma
   * sessão depois da troca de senha.
   */
  create(
    user: { id: string; passwordHash: string },
    token: NewRefreshToken,
  ): Promise<boolean>;
  /**
   * De uma vez só: troca o hash, revoga todas as sessões do usuário e abre uma
   * nova. Devolve false, sem mudar nada, se currentHash já não for o atual.
   */
  changePassword(
    change: { userId: string; currentHash: string; newHash: string },
    token: NewRefreshToken,
    now: Date,
  ): Promise<boolean>;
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
