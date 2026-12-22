import {
  EmailInUseError,
  InvalidCredentialsError,
  InvalidSessionError,
  WrongPasswordError,
} from '../domain/errors';
import { assertValidPassword, normalizeEmail, type User } from '../domain/user';
import type { Clock, PasswordHasher, TokenIssuer } from './ports/security';
import type { SessionRepository } from './ports/session.repository';
import type { UserRepository } from './ports/user.repository';

export const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface Tokens {
  accessToken: string;
  refreshToken: string;
}

export class StartSession {
  constructor(
    private readonly sessions: SessionRepository,
    private readonly tokens: TokenIssuer,
    private readonly clock: Clock,
  ) {}

  async execute(user: User): Promise<Tokens> {
    const { token, hash } = this.tokens.refreshToken();
    const expiresAt = new Date(this.clock.now().getTime() + REFRESH_TTL_MS);
    if (!(await this.sessions.create(user, { hash, expiresAt }))) {
      throw new InvalidCredentialsError();
    }
    return {
      accessToken: await this.tokens.accessToken(user.id),
      refreshToken: token,
    };
  }
}

export class RegisterUser {
  constructor(
    private readonly users: UserRepository,
    private readonly hasher: PasswordHasher,
    private readonly startSession: StartSession,
  ) {}

  async execute(input: { email: string; name: string; password: string }) {
    const email = normalizeEmail(input.email);
    assertValidPassword(input.password, email);
    if (await this.users.findByEmail(email)) throw new EmailInUseError();

    const user = await this.users.create({
      email,
      name: input.name.trim(),
      passwordHash: await this.hasher.hash(input.password),
    });
    return { user, tokens: await this.startSession.execute(user) };
  }
}

export class Login {
  constructor(
    private readonly users: UserRepository,
    private readonly hasher: PasswordHasher,
    private readonly startSession: StartSession,
  ) {}

  async execute(input: { email: string; password: string }) {
    const user = await this.users.findByEmail(normalizeEmail(input.email));
    const matches = await this.hasher.verify(
      input.password,
      user?.passwordHash ?? null,
    );
    if (!user || !matches) throw new InvalidCredentialsError();
    return { user, tokens: await this.startSession.execute(user) };
  }
}

export class ChangePassword {
  constructor(
    private readonly users: UserRepository,
    private readonly sessions: SessionRepository,
    private readonly hasher: PasswordHasher,
    private readonly tokens: TokenIssuer,
    private readonly clock: Clock,
  ) {}

  async execute(input: {
    userId: string;
    currentPassword: string;
    newPassword: string;
  }): Promise<Tokens> {
    const user = await this.users.findById(input.userId);
    if (!user) throw new InvalidSessionError();
    if (!(await this.hasher.verify(input.currentPassword, user.passwordHash))) {
      throw new WrongPasswordError();
    }
    assertValidPassword(input.newPassword, user.email);

    const newHash = await this.hasher.hash(input.newPassword);
    const now = this.clock.now();
    const next = this.tokens.refreshToken();
    const changed = await this.sessions.changePassword(
      { userId: user.id, currentHash: user.passwordHash, newHash },
      { hash: next.hash, expiresAt: new Date(now.getTime() + REFRESH_TTL_MS) },
      now,
    );
    // Outra troca terminou antes: a senha informada já não é a atual.
    if (!changed) throw new WrongPasswordError();
    return {
      accessToken: await this.tokens.accessToken(user.id),
      refreshToken: next.token,
    };
  }
}

export class RefreshSession {
  constructor(
    private readonly sessions: SessionRepository,
    private readonly tokens: TokenIssuer,
    private readonly clock: Clock,
  ) {}

  async execute(refreshToken: string | undefined): Promise<Tokens> {
    if (!refreshToken) throw new InvalidSessionError();
    const now = this.clock.now();
    const next = this.tokens.refreshToken();
    const owner = await this.sessions.rotate(
      this.tokens.hashRefreshToken(refreshToken),
      { hash: next.hash, expiresAt: new Date(now.getTime() + REFRESH_TTL_MS) },
      now,
    );
    if (!owner) throw new InvalidSessionError();
    return {
      accessToken: await this.tokens.accessToken(owner.userId),
      refreshToken: next.token,
    };
  }
}

export class Logout {
  constructor(
    private readonly sessions: SessionRepository,
    private readonly tokens: TokenIssuer,
    private readonly clock: Clock,
  ) {}

  async execute(refreshToken: string | undefined): Promise<void> {
    if (!refreshToken) return;
    await this.sessions.revokeByTokenHash(
      this.tokens.hashRefreshToken(refreshToken),
      this.clock.now(),
    );
  }
}

export class GetProfile {
  constructor(private readonly users: UserRepository) {}

  async execute(userId: string): Promise<User> {
    const user = await this.users.findById(userId);
    if (!user) throw new InvalidSessionError();
    return user;
  }
}
