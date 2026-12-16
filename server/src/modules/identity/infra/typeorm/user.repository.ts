import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { DataSource, QueryFailedError } from 'typeorm';
import type { UserRepository } from '../../application/ports/user.repository';
import { EmailInUseError } from '../../domain/errors';
import type { User } from '../../domain/user';
import { UserOrmEntity } from './orm-entities';

const toDomain = (row: UserOrmEntity): User => ({
  id: row.id,
  email: row.email,
  name: row.name,
  passwordHash: row.passwordHash,
  createdAt: row.createdAt,
});

@Injectable()
export class TypeOrmUserRepository implements UserRepository {
  constructor(private readonly dataSource: DataSource) {}

  private get repo() {
    return this.dataSource.getRepository(UserOrmEntity);
  }

  async findByEmail(email: string) {
    const row = await this.repo.findOneBy({ email });
    return row && toDomain(row);
  }

  async findById(id: string) {
    const row = await this.repo.findOneBy({ id });
    return row && toDomain(row);
  }

  async create(input: { email: string; name: string; passwordHash: string }) {
    const user: User = { ...input, id: randomUUID(), createdAt: new Date() };
    try {
      await this.repo.insert(user);
    } catch (error) {
      const unique =
        error instanceof QueryFailedError &&
        (error.driverError as { code?: string }).code === '23505';
      throw unique ? new EmailInUseError() : error;
    }
    return user;
  }
}
