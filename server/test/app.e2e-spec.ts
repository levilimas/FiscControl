import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { hash } from 'bcrypt';
import { createHash, randomUUID } from 'node:crypto';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/app.setup';
import {
  SESSION_REPOSITORY,
  type SessionRepository,
} from '../src/modules/identity/application/ports/session.repository';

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

  const login = (email: string, password: string) =>
    http().post('/api/v1/auth/login').send({ email, password });

  const changePassword = (accessToken: string, body: object) =>
    http()
      .post('/api/v1/me/password')
      .set('Authorization', `Bearer ${accessToken}`)
      .send(body);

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
      ['senha comum', { password: 'senha123' }],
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

  describe('pedido de outro site', () => {
    const logout = () => http().post('/api/v1/auth/logout');

    it.each([
      ['Sec-Fetch-Site', 'cross-site'],
      ['Sec-Fetch-Site', 'same-site'],
      ['Origin', 'https://outro.test'],
      ['Origin', 'null'],
    ])('403 com %s: %s', async (header, value) => {
      const res = await logout().set(header, value).expect(403);
      expect(res.headers['set-cookie']).toBeUndefined();
    });

    it('aceita a própria origem', async () => {
      await logout().set('Sec-Fetch-Site', 'same-origin').expect(204);
      await logout()
        .set('Host', 'app.test')
        .set('Origin', 'https://app.test')
        .expect(204);
    });
  });

  it('400 para nome com caractere de controle', () =>
    http()
      .post('/api/v1/auth/register')
      .send({ ...newUser(), name: 'Ana\u0000' })
      .expect(400));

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

  it('limita o login por e-mail somando IPs, sem revelar se ele existe', async () => {
    const { user } = await register();
    process.env.VERCEL = '1';
    try {
      const blocked: string[] = [];
      for (const email of [user.email, newUser().email]) {
        const from = (ip: string) =>
          login(email, 'senha-errada').set('x-real-ip', ip);
        await from('203.0.113.1').expect(401);
        // Pula para perto do teto: 100 logins com bcrypt deixariam o teste lento.
        await db.query('UPDATE rate_limits SET count = 99 WHERE key = $1', [
          createHash('sha256').update(`login-email:${email}`).digest('hex'),
        ]);
        await from('203.0.113.2').expect(401);
        blocked.push((await from('203.0.113.3').expect(429)).text);
      }
      expect(blocked[0]).toBe(blocked[1]);
    } finally {
      delete process.env.VERCEL;
    }
  });

  it('um IP só não gasta o teto do e-mail e não tranca o dono', async () => {
    const { user } = await register();
    process.env.VERCEL = '1';
    try {
      for (let i = 0; i < 12; i++) {
        await login(user.email, 'senha-errada').set('x-real-ip', '203.0.113.1');
      }
      const rows: { count: number }[] = await db.query(
        'SELECT count FROM rate_limits WHERE key = $1',
        [
          createHash('sha256')
            .update(`login-email:${user.email}`)
            .digest('hex'),
        ],
      );
      expect(rows[0].count).toBe(10);
      await login(user.email, password)
        .set('x-real-ip', '203.0.113.2')
        .expect(200);
    } finally {
      delete process.env.VERCEL;
    }
  }, 20_000);

  describe('POST /me/password', () => {
    const newPassword = 'girafa-azul-danca';
    const body = { currentPassword: password, newPassword };

    it('troca a senha, derruba as outras sessões e abre uma nova', async () => {
      const { user, cookie, body: session } = await register();
      const other = cookieOf(await login(user.email, password).expect(200));

      const res = await changePassword(session.accessToken, body).expect(200);
      expect(res.body).toEqual({ accessToken: expect.any(String) as string });
      expect(String(res.headers['set-cookie'])).toContain('HttpOnly');
      expect(String(res.headers['set-cookie'])).toContain('Path=/api/v1/auth');

      await refresh(cookie).expect(401);
      await refresh(other).expect(401);
      await refresh(cookieOf(res)).expect(200);
      await login(user.email, password).expect(401);
      await login(user.email, newPassword).expect(200);
    });

    it('não derruba a sessão de outro usuário', async () => {
      const ana = await register();
      const bia = await register();
      await changePassword(ana.body.accessToken, body).expect(200);
      await refresh(bia.cookie).expect(200);
    });

    it.each([
      ['wrong-password', { ...body, currentPassword: 'errada' }],
      ['invalid-password', { ...body, newPassword: 'curta' }],
      ['invalid-password', { ...body, newPassword: 'senha123' }],
      ['invalid-password', { ...body, newPassword: 'x7'.repeat(1000) }],
    ])('400 %s, sem mexer na sessão', async (code, sent) => {
      const { body: session, cookie, user } = await register();
      const res = await changePassword(session.accessToken, sent).expect(400);
      expect(res.headers['content-type']).toContain('application/problem+json');
      expect(JSON.parse(res.text)).toMatchObject({ type: `/errors/${code}` });
      await refresh(cookie).expect(200);
      await login(user.email, password).expect(200);
    });

    it('401 sem token', async () => {
      await http().post('/api/v1/me/password').send(body).expect(401);
    });

    it('quem já tem senha fraca entra e consegue trocar', async () => {
      const { user, body: session } = await register();
      await db.query('UPDATE users SET password_hash = $1 WHERE id = $2', [
        await hash('12345678', 4),
        session.user.id,
      ]);
      const res = await login(user.email, '12345678').expect(200);
      const { accessToken } = res.body as { accessToken: string };
      await changePassword(accessToken, {
        currentPassword: '12345678',
        newPassword,
      }).expect(200);
    });

    it('bloqueia depois de 10 tentativas do mesmo usuário', async () => {
      const { body: session } = await register();
      const wrong = { ...body, currentPassword: 'errada' };
      for (let i = 0; i < 10; i++) {
        await changePassword(session.accessToken, wrong).expect(400);
      }
      await changePassword(session.accessToken, body).expect(429);
    }, 20_000);

    it('duas trocas simultâneas: só uma passa', async () => {
      const { body: session } = await register();
      const results = await Promise.all([
        changePassword(session.accessToken, body),
        changePassword(session.accessToken, body),
      ]);
      expect(results.map((r) => r.status).sort()).toEqual([200, 400]);
    });

    describe('corridas, com a ordem forçada por lock', () => {
      const token = () => ({
        hash: createHash('sha256').update(randomUUID()).digest('hex'),
        expiresAt: new Date(Date.now() + 60_000),
      });

      async function currentHash(userId: string) {
        const rows: { password_hash: string }[] = await db.query(
          'SELECT password_hash FROM users WHERE id = $1',
          [userId],
        );
        return rows[0].password_hash;
      }

      async function waitForBlocked(count: number) {
        for (let i = 0; i < 200; i++) {
          const rows: { n: number }[] = await db.query(
            `SELECT count(*)::int AS n FROM pg_stat_activity
             WHERE datname = current_database() AND wait_event_type = 'Lock'`,
          );
          if (rows[0].n >= count) return;
          await new Promise((resolve) => setTimeout(resolve, 20));
        }
        throw new Error(`esperava ${count} transações bloqueadas`);
      }

      /** Segura a linha enquanto as chamadas entram na fila, na ordem dada. */
      async function queueBehind<T>(
        lockSql: string,
        userId: string,
        calls: (() => Promise<T>)[],
      ) {
        const holder = db.createQueryRunner();
        const running: Promise<T>[] = [];
        await holder.startTransaction();
        try {
          await holder.query(lockSql, [userId]);
          for (const call of calls) {
            running.push(call());
            await waitForBlocked(running.length);
          }
        } finally {
          await holder.commitTransaction();
          await holder.release();
        }
        return Promise.all(running);
      }

      const lockSession =
        'SELECT 1 FROM auth_sessions WHERE user_id = $1 FOR UPDATE';
      const lockUser = 'SELECT 1 FROM users WHERE id = $1 FOR UPDATE';

      it.each(['refresh primeiro', 'troca primeiro'])(
        'refresh da sessão antiga não sobrevive: %s',
        async (order) => {
          const { cookie, body: session } = await register();
          // then() dispara a requisição, que o supertest só envia ao ser esperada.
          const calls = [
            () => refresh(cookie).then((r) => r),
            () => changePassword(session.accessToken, body).then((r) => r),
          ];
          const refreshFirst = order === 'refresh primeiro';
          if (!refreshFirst) calls.reverse();
          const results = await queueBehind(
            lockSession,
            session.user.id,
            calls,
          );
          if (!refreshFirst) results.reverse();
          const [rotated, changed] = results;

          expect(changed.status).toBe(200);
          expect(rotated.status).toBe(refreshFirst ? 200 : 401);
          if (refreshFirst) await refresh(cookieOf(rotated)).expect(401);
          await refresh(cookieOf(changed)).expect(200);
        },
      );

      it.each(['login primeiro', 'troca primeiro'])(
        'login com a senha antiga não deixa sessão viva: %s',
        async (order) => {
          const { body: session } = await register();
          const id = session.user.id;
          const sessions = app!.get<SessionRepository>(SESSION_REPOSITORY);
          const oldHash = await currentHash(id);
          // Direto no repositório: é depois do bcrypt que a ordem importa.
          const calls = [
            () => sessions.create({ id, passwordHash: oldHash }, token()),
            () =>
              sessions.changePassword(
                { userId: id, currentHash: oldHash, newHash: 'novo' },
                token(),
                new Date(),
              ),
          ];
          const loginFirst = order === 'login primeiro';
          if (!loginFirst) calls.reverse();
          const results = await queueBehind(lockUser, id, calls);
          if (!loginFirst) results.reverse();

          expect(results).toEqual([loginFirst, true]);
          const alive: unknown[] = await db.query(
            'SELECT 1 FROM auth_sessions WHERE user_id = $1 AND revoked_at IS NULL',
            [id],
          );
          expect(alive).toHaveLength(1);
        },
      );
    });
  });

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
