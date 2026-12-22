import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import {
  ChangePassword,
  GetProfile,
  Login,
  Logout,
  RefreshSession,
  RegisterUser,
  StartSession,
} from './application/auth.service';
import {
  CLOCK,
  PASSWORD_HASHER,
  TOKEN_ISSUER,
  type Clock,
  type PasswordHasher,
  type TokenIssuer,
} from './application/ports/security';
import {
  SESSION_REPOSITORY,
  type SessionRepository,
} from './application/ports/session.repository';
import {
  USER_REPOSITORY,
  type UserRepository,
} from './application/ports/user.repository';
import { AuthController } from './infra/http/auth.controller';
import {
  BcryptPasswordHasher,
  JwtTokenIssuer,
} from './infra/security/adapters';
import { RateLimiter } from '../../shared/http/rate-limiter';
import { TypeOrmSessionRepository } from './infra/typeorm/session.repository';
import { TypeOrmUserRepository } from './infra/typeorm/user.repository';

@Module({
  imports: [JwtModule.register({})],
  controllers: [AuthController],
  exports: [JwtModule],
  providers: [
    RateLimiter,
    { provide: USER_REPOSITORY, useClass: TypeOrmUserRepository },
    { provide: SESSION_REPOSITORY, useClass: TypeOrmSessionRepository },
    { provide: PASSWORD_HASHER, useClass: BcryptPasswordHasher },
    { provide: TOKEN_ISSUER, useClass: JwtTokenIssuer },
    { provide: CLOCK, useValue: { now: () => new Date() } satisfies Clock },
    {
      provide: StartSession,
      inject: [SESSION_REPOSITORY, TOKEN_ISSUER, CLOCK],
      useFactory: (s: SessionRepository, t: TokenIssuer, c: Clock) =>
        new StartSession(s, t, c),
    },
    {
      provide: RegisterUser,
      inject: [USER_REPOSITORY, PASSWORD_HASHER, StartSession],
      useFactory: (u: UserRepository, h: PasswordHasher, s: StartSession) =>
        new RegisterUser(u, h, s),
    },
    {
      provide: Login,
      inject: [USER_REPOSITORY, PASSWORD_HASHER, StartSession],
      useFactory: (u: UserRepository, h: PasswordHasher, s: StartSession) =>
        new Login(u, h, s),
    },
    {
      provide: ChangePassword,
      inject: [
        USER_REPOSITORY,
        SESSION_REPOSITORY,
        PASSWORD_HASHER,
        TOKEN_ISSUER,
        CLOCK,
      ],
      useFactory: (
        u: UserRepository,
        s: SessionRepository,
        h: PasswordHasher,
        t: TokenIssuer,
        c: Clock,
      ) => new ChangePassword(u, s, h, t, c),
    },
    {
      provide: RefreshSession,
      inject: [SESSION_REPOSITORY, TOKEN_ISSUER, CLOCK],
      useFactory: (s: SessionRepository, t: TokenIssuer, c: Clock) =>
        new RefreshSession(s, t, c),
    },
    {
      provide: Logout,
      inject: [SESSION_REPOSITORY, TOKEN_ISSUER, CLOCK],
      useFactory: (s: SessionRepository, t: TokenIssuer, c: Clock) =>
        new Logout(s, t, c),
    },
    {
      provide: GetProfile,
      inject: [USER_REPOSITORY],
      useFactory: (u: UserRepository) => new GetProfile(u),
    },
  ],
})
export class IdentityModule {}
