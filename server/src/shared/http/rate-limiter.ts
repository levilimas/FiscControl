import { Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { createHash } from 'node:crypto';
import { DataSource } from 'typeorm';
import { DomainError } from '../domain-error';

export class TooManyAttemptsError extends DomainError {
  readonly code = 'too-many-attempts';
  constructor() {
    super('Muitas tentativas. Espere alguns minutos e tente de novo');
  }
}

/** Na Vercel, x-real-ip é escrito pela plataforma; fora dela, não é confiável. */
export function clientIp(request: Request): string {
  const real = process.env.VERCEL ? request.headers['x-real-ip'] : undefined;
  return (typeof real === 'string' && real) || request.ip || 'desconhecido';
}

/** Contador no Postgres: em função serverless, a memória não é compartilhada. */
@Injectable()
export class RateLimiter {
  constructor(private readonly dataSource: DataSource) {}

  async hit(key: string, limit: number, windowMinutes: number) {
    await this.dataSource.query(
      `DELETE FROM rate_limits WHERE expires_at <= now()`,
    );
    const rows: { count: number }[] = await this.dataSource.query(
      `INSERT INTO rate_limits (key, count, expires_at)
       VALUES ($1, 1, now() + $2 * interval '1 minute')
       ON CONFLICT (key) DO UPDATE SET count = rate_limits.count + 1
       RETURNING count`,
      [createHash('sha256').update(key).digest('hex'), windowMinutes],
    );
    if (rows[0].count > limit) throw new TooManyAttemptsError();
  }
}
