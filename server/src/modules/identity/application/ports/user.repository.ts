import type { User } from '../../domain/user';

export const USER_REPOSITORY = Symbol('UserRepository');

export interface UserRepository {
  findByEmail(email: string): Promise<User | null>;
  findById(id: string): Promise<User | null>;
  /** Lança EmailInUseError se o e-mail já existir, inclusive em corrida. */
  create(input: {
    email: string;
    name: string;
    passwordHash: string;
  }): Promise<User>;
}
