export interface RefreshTokenState {
  expiresAt: Date;
  usedAt: Date | null;
}

export interface SessionState {
  revokedAt: Date | null;
}

export type RotationDecision = 'rotate' | 'reject' | 'revoke-session';

/**
 * Um refresh token vale uma vez. Se um token já usado reaparece, alguém tem
 * uma cópia dele, e não dá para saber quem é o dono: a sessão inteira cai.
 */
export function decideRotation(
  token: RefreshTokenState,
  session: SessionState,
  now: Date,
): RotationDecision {
  if (session.revokedAt) return 'reject';
  if (token.usedAt) return 'revoke-session';
  if (token.expiresAt <= now) return 'reject';
  return 'rotate';
}
