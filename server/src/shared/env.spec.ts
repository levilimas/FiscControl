import { loadEnv } from './env';

describe('loadEnv', () => {
  const ok = {
    DATABASE_URL: 'postgres://x',
    JWT_ACCESS_SECRET: 'a'.repeat(32),
  };

  it('aceita a configuração completa', () => {
    expect(loadEnv(ok).jwtAccessSecret).toHaveLength(32);
  });

  it.each([undefined, '', 'curto'])('não sobe com o segredo %p', (secret) => {
    expect(() => loadEnv({ ...ok, JWT_ACCESS_SECRET: secret })).toThrow(
      /JWT_ACCESS_SECRET/,
    );
  });

  it('não sobe sem DATABASE_URL', () => {
    expect(() => loadEnv({ ...ok, DATABASE_URL: undefined })).toThrow(
      /DATABASE_URL/,
    );
  });
});
