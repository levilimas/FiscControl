import { Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { createHash, randomBytes } from 'node:crypto';
import { ENV, type Env } from '../../../../shared/env';
import type {
  PasswordHasher,
  TokenIssuer,
} from '../../application/ports/security';

const ROUNDS = 12;

@Injectable()
export class BcryptPasswordHasher implements PasswordHasher {
  private readonly dummyHash = bcrypt.hash('usuario-inexistente', ROUNDS);

  hash(password: string) {
    return bcrypt.hash(password, ROUNDS);
  }

  async verify(password: string, hash: string | null) {
    const matches = await bcrypt.compare(
      password,
      hash ?? (await this.dummyHash),
    );
    return hash !== null && matches;
  }
}

@Injectable()
export class JwtTokenIssuer implements TokenIssuer {
  constructor(
    private readonly jwt: JwtService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  accessToken(userId: string) {
    return this.jwt.signAsync(
      { sub: userId },
      {
        secret: this.env.jwtAccessSecret,
        algorithm: 'HS256',
        expiresIn: '15m',
      },
    );
  }

  refreshToken() {
    const token = randomBytes(32).toString('base64url');
    return { token, hash: this.hashRefreshToken(token) };
  }

  hashRefreshToken(token: string) {
    return createHash('sha256').update(token).digest('hex');
  }
}
