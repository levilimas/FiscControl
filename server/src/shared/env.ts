export interface Env {
  databaseUrl: string;
  jwtAccessSecret: string;
  isProduction: boolean;
}

export const ENV = Symbol('Env');

/** Sem valor padrão de propósito: faltou configuração, o app não sobe. */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const databaseUrl = source.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL não está definida');

  const jwtAccessSecret = source.JWT_ACCESS_SECRET;
  if (!jwtAccessSecret || jwtAccessSecret.length < 32) {
    throw new Error(
      'JWT_ACCESS_SECRET precisa estar definida, com pelo menos 32 caracteres',
    );
  }

  return {
    databaseUrl,
    jwtAccessSecret,
    isProduction: source.NODE_ENV === 'production',
  };
}
