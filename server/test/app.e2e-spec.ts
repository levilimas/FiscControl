import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/app.setup';

// Sobe o AppModule real contra o Postgres de DATABASE_URL e roda as
// migrations. Não apaga nada: cada teste cria o próprio usuário.
describe('identity (e2e)', () => {
  const secret = 'segredo-somente-de-teste-com-32-caracteres';
  let app: INestApplication<App> | undefined;
  let db: DataSource;

  const http = () => request(app!.getHttpServer());
  const password = 'uma-senha-boa';
  const newUser = () => ({
    email: `${randomUUID()}@exemplo.test`,
    name: 'Ana',
    password,
  });

  async function register(user = newUser()) {
    const res = await http()
      .post('/api/v1/auth/register')
      .send(user)
      .expect(201);
    return {
      user,
      body: res.body as { accessToken: string; user: { id: string } },
      cookie: cookieOf(res),
      setCookie: String(res.headers['set-cookie']),
    };
  }

  function cookieOf(res: request.Response) {
    return String(res.headers['set-cookie']).split(';')[0];
  }

  const refresh = (cookie: string) =>
    http().post('/api/v1/auth/refresh').set('Cookie', cookie);

  /** Passa da tolerância de 30 s sem esperar por ela. */
  const ageUsedTokens = (userId: string) =>
    db.query(
      `UPDATE refresh_tokens SET used_at = used_at - interval '31 seconds'
       WHERE session_id IN (SELECT id FROM auth_sessions WHERE user_id = $1)`,
      [userId],
    );

  beforeAll(async () => {
    process.env.JWT_ACCESS_SECRET = secret;
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    setupApp(app);
    await app.init();
    db = app.get(DataSource);
    await db.runMigrations();
  }, 60_000);

  beforeEach(() => db.query('DELETE FROM rate_limits'));

  afterAll(async () => {
    await app?.close();
  });

  describe('cadastro', () => {
    it('devolve o access token no corpo e o refresh só em cookie httpOnly', async () => {
      const { body, setCookie, user } = await register();
      expect(body).toEqual({
        accessToken: expect.any(String) as string,
        user: {
          id: expect.any(String) as string,
          email: user.email,
          name: 'Ana',
        },
      });
      expect(setCookie).toContain('fc_refresh=');
      expect(setCookie).toContain('HttpOnly');
      expect(setCookie).toContain('SameSite=Strict');
      expect(setCookie).toContain('Path=/api/v1/auth');
    });

    it('guarda o refresh token como hash', async () => {
      const { cookie } = await register();
      const raw = cookie.split('=')[1];
      const rows: unknown[] = await db.query(
        'SELECT 1 FROM refresh_tokens WHERE hash = $1',
        [raw],
      );
      expect(rows).toHaveLength(0);
    });

    it('409 para e-mail repetido, mesmo com outra caixa', async () => {
      const { user } = await register();
      const res = await http()
        .post('/api/v1/auth/register')
        .send({ ...user, email: user.email.toUpperCase() })
        .expect(409);
      expect(res.headers['content-type']).toContain('application/problem+json');
    });

    it.each([
      ['senha curta', { password: '123' }],
      ['e-mail inválido', { email: 'nao-e-email' }],
      ['nome em branco', { name: '   ' }],
      ['campo desconhecido', { admin: true }],
    ])('400 para %s', async (_, change) => {
      await http()
        .post('/api/v1/auth/register')
        .send({ ...newUser(), ...change })
        .expect(400);
    });
  });

  describe('login', () => {
    it('entra com a senha certa', async () => {
      const { user } = await register();
      await http()
        .post('/api/v1/auth/login')
        .send({ email: user.email, password })
        .expect(200);
    });

    it('responde igual para senha errada e para e-mail que não existe', async () => {
      const { user } = await register();
      const wrong = await http()
        .post('/api/v1/auth/login')
        .send({ email: user.email, password: 'outra-senha' })
        .expect(401);
      const unknown = await http()
        .post('/api/v1/auth/login')
        .send({ email: newUser().email, password })
        .expect(401);
      expect(wrong.text).toBe(unknown.text);
    });
  });

  it('bloqueia o login depois de 10 tentativas no mesmo e-mail', async () => {
    const { user } = await register();
    const attempt = () =>
      http()
        .post('/api/v1/auth/login')
        .send({ email: user.email, password: 'senha-errada' });
    for (let i = 0; i < 10; i++) await attempt().expect(401);
    await attempt().expect(429);
  }, 20_000);

  describe('GET /me', () => {
    it('devolve o dono do token, sem o hash da senha', async () => {
      const { body } = await register();
      const res = await http()
        .get('/api/v1/me')
        .set('Authorization', `Bearer ${body.accessToken}`)
        .expect(200);
      expect(res.body).toEqual(body.user);
    });

    it('401 sem token', async () => {
      await http().get('/api/v1/me').expect(401);
    });

    it.each([
      ['assinado com outro segredo', { secret: 'default_jwt_access_secret' }],
      ['expirado', { secret, expiresIn: -10 }],
    ])('401 com token %s', async (_, options) => {
      const { body } = await register();
      const token = new JwtService().sign({ sub: body.user.id }, options);
      await http()
        .get('/api/v1/me')
        .set('Authorization', `Bearer ${token}`)
        .expect(401);
    });

    it('401 com token sem assinatura (alg none)', async () => {
      const { body } = await register();
      const part = (value: object) =>
        Buffer.from(JSON.stringify(value)).toString('base64url');
      const token = `${part({ alg: 'none', typ: 'JWT' })}.${part({ sub: body.user.id })}.`;
      await http()
        .get('/api/v1/me')
        .set('Authorization', `Bearer ${token}`)
        .expect(401);
    });
  });

  describe('refresh', () => {
    it('401 sem cookie e com cookie inventado', async () => {
      await http().post('/api/v1/auth/refresh').expect(401);
      await refresh('fc_refresh=inventado').expect(401);
    });

    it('troca o token a cada uso', async () => {
      const { cookie } = await register();
      const first = await refresh(cookie).expect(200);
      const next = cookieOf(first);
      expect(next).not.toBe(cookie);
      await refresh(next).expect(200);
    });

    it('reuso de um token antigo derruba a sessão inteira', async () => {
      const { body, cookie } = await register();
      const next = cookieOf(await refresh(cookie).expect(200));
      await ageUsedTokens(body.user.id);
      await refresh(cookie).expect(401);
      await refresh(next).expect(401);
    });

    it('aceita repetir a troca se a resposta se perdeu', async () => {
      const { cookie } = await register();
      await refresh(cookie).expect(200);
      const again = cookieOf(await refresh(cookie).expect(200));
      await refresh(again).expect(200);
    });

    it('derrubar uma sessão não derruba as outras do mesmo usuário', async () => {
      const { user, body, cookie } = await register();
      const other = cookieOf(
        await http()
          .post('/api/v1/auth/login')
          .send({ email: user.email, password })
          .expect(200),
      );
      await refresh(cookie).expect(200);
      await ageUsedTokens(body.user.id);
      await refresh(cookie).expect(401);
      await refresh(other).expect(200);
    });

    it('401 com token vencido', async () => {
      const { body, cookie } = await register();
      await db.query(
        `UPDATE refresh_tokens SET expires_at = now() - interval '1 second'
         WHERE session_id IN (SELECT id FROM auth_sessions WHERE user_id = $1)`,
        [body.user.id],
      );
      await refresh(cookie).expect(401);
    });

    it('duas trocas simultâneas do mesmo token não derrubam a sessão', async () => {
      const { cookie } = await register();
      const results = await Promise.all([refresh(cookie), refresh(cookie)]);
      expect(results.map((r) => r.status)).toEqual([200, 200]);
      await refresh(cookieOf(results[1])).expect(200);
    });
  });

  describe('logout', () => {
    it('invalida o refresh token e limpa o cookie', async () => {
      const { cookie } = await register();
      const res = await http()
        .post('/api/v1/auth/logout')
        .set('Cookie', cookie)
        .expect(204);
      expect(String(res.headers['set-cookie'])).toContain('fc_refresh=;');
      await refresh(cookie).expect(401);
    });

    it('é idempotente, inclusive sem cookie', async () => {
      await http().post('/api/v1/auth/logout').expect(204);
    });
  });
});
