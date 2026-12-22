export interface RefreshTokenState {
  expiresAt: Date;
  usedAt: Date | null;
}

export interface SessionState {
  revokedAt: Date | null;
}

export type RotationDecision = 'rotate' | 'reject' | 'revoke-session';

/** Tempo para repetir uma troca cuja resposta não chegou ao navegador. */
export const REUSE_GRACE_MS = 30_000;

/**
 * Um refresh token vale uma vez. Se um token já usado reaparece depois da
 * tolerância, alguém tem uma cópia dele, e não dá para saber quem é o dono: a
 * sessão inteira cai.
 */
export function decideRotation(
  token: RefreshTokenState,
  session: SessionState,
  now: Date,
): RotationDecision {
  if (session.revokedAt) return 'reject';
  if (token.usedAt && now.getTime() - token.usedAt.getTime() > REUSE_GRACE_MS) {
    return 'revoke-session';
  }
  if (token.expiresAt <= now) return 'reject';
  return 'rotate';
}
