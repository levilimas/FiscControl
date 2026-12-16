import { decideRotation } from './refresh-rotation';

describe('decideRotation', () => {
  const now = new Date('2026-12-15T12:00:00Z');
  const later = new Date('2026-12-16T12:00:00Z');
  const before = new Date('2026-12-14T12:00:00Z');

  it.each([
    ['token novo em sessão ativa', later, null, null, 'rotate'],
    ['token expirado', before, null, null, 'reject'],
    ['token no instante exato da expiração', now, null, null, 'reject'],
    ['token já usado', later, before, null, 'revoke-session'],
    ['token já usado e expirado', before, before, null, 'revoke-session'],
    ['sessão revogada', later, null, before, 'reject'],
  ])('%s: %s', (_, expiresAt, usedAt, revokedAt, expected) => {
    expect(decideRotation({ expiresAt, usedAt }, { revokedAt }, now)).toBe(
      expected,
    );
  });
});
