import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { DataSource, EntityManager, IsNull } from 'typeorm';
import type {
  NewRefreshToken,
  SessionRepository,
} from '../../application/ports/session.repository';
import { decideRotation } from '../../domain/refresh-rotation';
import {
  RefreshTokenOrmEntity,
  SessionOrmEntity,
  UserOrmEntity,
} from './orm-entities';

@Injectable()
export class TypeOrmSessionRepository implements SessionRepository {
  constructor(private readonly dataSource: DataSource) {}

  create(user: { id: string; passwordHash: string }, token: NewRefreshToken) {
    return this.dataSource.transaction(async (m) => {
      // O lock faz a troca de senha esperar esta sessão existir para revogá-la,
      // ou faz este login esperar a troca e não achar mais o hash antigo.
      const current = await m.findOne(UserOrmEntity, {
        where: { id: user.id, passwordHash: user.passwordHash },
        lock: { mode: 'pessimistic_read' },
      });
      if (!current) return false;
      await this.insertSession(m, user.id, token);
      return true;
    });
  }

  changePassword(
    change: { userId: string; currentHash: string; newHash: string },
    token: NewRefreshToken,
    now: Date,
  ) {
    return this.dataSource.transaction(async (m) => {
      const { affected } = await m.update(
        UserOrmEntity,
        { id: change.userId, passwordHash: change.currentHash },
        { passwordHash: change.newHash },
      );
      if (!affected) return false;
      // Espera a rotação em andamento, que trava a mesma linha: o token que ela
      // emitir pertence a uma sessão revogada aqui.
      await m.update(
        SessionOrmEntity,
        { userId: change.userId, revokedAt: IsNull() },
        { revokedAt: now },
      );
      await this.insertSession(m, change.userId, token);
      return true;
    });
  }

  rotate(currentHash: string, next: NewRefreshToken, now: Date) {
    // A revogação por reuso precisa ser commitada, então nada aqui lança.
    return this.dataSource.transaction(async (m) => {
      const session = await this.lockSessionOf(m, currentHash);
      if (!session) return null;

      // Relido depois do lock: outra requisição pode ter usado o token.
      const token = await m.findOneByOrFail(RefreshTokenOrmEntity, {
        hash: currentHash,
      });

      switch (decideRotation(token, session, now)) {
        case 'reject':
          return null;
        case 'revoke-session':
          await m.update(SessionOrmEntity, session.id, { revokedAt: now });
          return null;
        case 'rotate':
          // Fica o primeiro uso: repetir não estende a tolerância.
          await m.update(RefreshTokenOrmEntity, currentHash, {
            usedAt: token.usedAt ?? now,
          });
          await m.insert(RefreshTokenOrmEntity, {
            ...next,
            sessionId: session.id,
          });
          return { userId: session.userId };
      }
    });
  }

  async revokeByTokenHash(hash: string, now: Date) {
    await this.dataSource.transaction(async (m) => {
      const session = await this.lockSessionOf(m, hash);
      if (session && !session.revokedAt) {
        await m.update(SessionOrmEntity, session.id, { revokedAt: now });
      }
    });
  }

  private async insertSession(
    m: EntityManager,
    userId: string,
    token: NewRefreshToken,
  ) {
    const id = randomUUID();
    await m.insert(SessionOrmEntity, { id, userId });
    await m.insert(RefreshTokenOrmEntity, { ...token, sessionId: id });
  }

  /**
   * Rotação e revogação travam a mesma linha, então não se cruzam: um logout
   * não perde para um refresh em andamento.
   */
  private async lockSessionOf(m: EntityManager, hash: string) {
    const token = await m.findOneBy(RefreshTokenOrmEntity, { hash });
    if (!token) return null;
    return m.findOne(SessionOrmEntity, {
      where: { id: token.sessionId },
      lock: { mode: 'pessimistic_write' },
    });
  }
}
