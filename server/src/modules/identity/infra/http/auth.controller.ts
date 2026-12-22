import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { CookieOptions, Request, Response } from 'express';
import { ENV, type Env } from '../../../../shared/env';
import { RateLimiter, clientIp } from '../../../../shared/http/rate-limiter';
import {
  GetProfile,
  Login,
  Logout,
  REFRESH_TTL_MS,
  RefreshSession,
  RegisterUser,
  type Tokens,
} from '../../application/auth.service';
import { normalizeEmail, type User } from '../../domain/user';
import { LoginDto, RegisterDto } from './dto';
import { CurrentUserId, JwtAuthGuard } from './jwt-auth.guard';

export const REFRESH_COOKIE = 'fc_refresh';

function readRefreshCookie(request: Request): string | undefined {
  const prefix = `${REFRESH_COOKIE}=`;
  return request.headers.cookie
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix))
    ?.slice(prefix.length);
}

const present = (user: User) => ({
  id: user.id,
  email: user.email,
  name: user.name,
});

@ApiTags('identity')
@Controller()
export class AuthController {
  constructor(
    private readonly registerUser: RegisterUser,
    private readonly loginUser: Login,
    private readonly refreshSession: RefreshSession,
    private readonly logoutUser: Logout,
    private readonly getProfile: GetProfile,
    private readonly limiter: RateLimiter,
    @Inject(ENV) private readonly env: Env,
  ) {}

  @Post('auth/register')
  async register(
    @Body() body: RegisterDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    await this.limiter.hit(`register:${clientIp(request)}`, 20, 60);
    const { user, tokens } = await this.registerUser.execute(body);
    return { user: present(user), ...this.deliver(response, tokens) };
  }

  @Post('auth/login')
  @HttpCode(200)
  async login(
    @Body() body: LoginDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const ip = clientIp(request);
    await this.limiter.hit(`login:${ip}`, 60, 15);
    await this.limiter.hit(`login:${ip}:${normalizeEmail(body.email)}`, 10, 15);
    const { user, tokens } = await this.loginUser.execute(body);
    return { user: present(user), ...this.deliver(response, tokens) };
  }

  @Post('auth/refresh')
  @HttpCode(200)
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const tokens = await this.refreshSession.execute(
      readRefreshCookie(request),
    );
    return this.deliver(response, tokens);
  }

  @Post('auth/logout')
  @HttpCode(204)
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    await this.logoutUser.execute(readRefreshCookie(request));
    response.clearCookie(REFRESH_COOKIE, this.cookieOptions());
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  async me(@CurrentUserId() userId: string) {
    return present(await this.getProfile.execute(userId));
  }

  /** O refresh token só sai em cookie httpOnly; o corpo leva o access token. */
  private deliver(response: Response, tokens: Tokens) {
    response.cookie(REFRESH_COOKIE, tokens.refreshToken, {
      ...this.cookieOptions(),
      maxAge: REFRESH_TTL_MS,
    });
    response.setHeader('Cache-Control', 'no-store');
    return { accessToken: tokens.accessToken };
  }

  private cookieOptions(): CookieOptions {
    return {
      httpOnly: true,
      secure: this.env.isProduction,
      sameSite: 'strict',
      path: '/api/v1/auth',
    };
  }
}
