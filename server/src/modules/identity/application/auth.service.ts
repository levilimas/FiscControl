import {
  EmailInUseError,
  InvalidCredentialsError,
  InvalidSessionError,
} from '../domain/errors';
import { assertValidPassword, normalizeEmail, type User } from '../domain/user';
import type { Clock, PasswordHasher, TokenIssuer } from './ports/security';
import type {
  NewRefreshToken,
  SessionRepository,
} from './ports/session.repository';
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

  async execute(userId: string): Promise<Tokens> {
    const { token, hash } = this.tokens.refreshToken();
    await this.sessions.create(userId, this.newToken(hash));
    return {
      accessToken: await this.tokens.accessToken(userId),
      refreshToken: token,
    };
  }

  private newToken(hash: string): NewRefreshToken {
    return {
      hash,
      expiresAt: new Date(this.clock.now().getTime() + REFRESH_TTL_MS),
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
    assertValidPassword(input.password);
    const email = normalizeEmail(input.email);
    if (await this.users.findByEmail(email)) throw new EmailInUseError();

    const user = await this.users.create({
      email,
      name: input.name.trim(),
      passwordHash: await this.hasher.hash(input.password),
    });
    return { user, tokens: await this.startSession.execute(user.id) };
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
    return { user, tokens: await this.startSession.execute(user.id) };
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
