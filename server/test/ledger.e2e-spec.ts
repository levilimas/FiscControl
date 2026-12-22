import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/app.setup';
import {
  addDays,
  nextPayday,
  todayInSaoPaulo,
} from '../src/modules/ledger/domain/calendar';

describe('ledger (e2e)', () => {
  let app: INestApplication<App> | undefined;
  let token: string;
  let accountId: string;
  const today = todayInSaoPaulo(new Date());

  type Method = 'get' | 'post' | 'patch' | 'delete';
  const call = (method: Method, path: string, as = token) =>
    request(app!.getHttpServer())
      [method](`/api/v1${path}`)
      .set('Authorization', `Bearer ${as}`);

  async function newUser() {
    const res = await request(app!.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: `${randomUUID()}@exemplo.test`,
        name: 'Ana',
        password: 'uma-senha-boa',
      })
      .expect(201);
    return (res.body as { accessToken: string }).accessToken;
  }

  async function newAccount(as = token) {
    const res = await call('post', '/accounts', as)
      .send({ name: 'Corrente', initialBalanceCents: 100_000 })
      .expect(201);
    return (res.body as { id: string }).id;
  }

  const expense = (over: object = {}) => ({
    accountId,
    nature: 'gasto',
    amountCents: 4590,
    description: 'Mercado',
    category: 'mercado',
    date: today,
    ...over,
  });

  beforeAll(async () => {
    process.env.JWT_ACCESS_SECRET =
      'segredo-somente-de-teste-com-32-caracteres';
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    setupApp(app);
    await app.init();
    await app.get(DataSource).runMigrations();
  }, 60_000);

  beforeEach(async () => {
    await app!.get(DataSource).query('DELETE FROM rate_limits');
    token = await newUser();
    accountId = await newAccount();
  });

  afterAll(() => app?.close());

  it.each(['/accounts', '/transactions', '/summary/monthly'])(
    '401 sem token em %s',
    (path) => call('get', path, 'x').expect(401),
  );

  it('saldo inicial mais lançamentos é igual ao saldo final', async () => {
    await call('post', '/transactions').send(expense()).expect(201);
    await call('post', '/transactions')
      .send(expense({ nature: 'renda', category: 'renda', amountCents: 10 }))
      .expect(201);
    const { body } = (await call('get', '/accounts').expect(200)) as {
      body: unknown;
    };
    expect(body).toMatchObject([{ balanceCents: 100_000 - 4590 + 10 }]);
  });

  it('mesma Idempotency-Key grava uma vez, mesmo em paralelo', async () => {
    const key = randomUUID();
    const send = () =>
      call('post', '/transactions').set('Idempotency-Key', key).send(expense());
    const [a, b] = await Promise.all([send(), send()]);
    expect([a.status, b.status]).toEqual([201, 201]);
    expect(a.body).toEqual(b.body);
    const { body } = (await call('get', '/transactions')) as { body: unknown };
    expect(body).toHaveLength(1);
  });

  it('409 para a mesma Idempotency-Key com outros dados', async () => {
    const key = randomUUID();
    const send = (over = {}) =>
      call('post', '/transactions')
        .set('Idempotency-Key', key)
        .send(expense(over));
    await send().expect(201);
    await send({ amountCents: 5490 }).expect(409);
    const { body } = (await call('get', '/transactions')) as { body: unknown };
    expect(body).toMatchObject([{ amountCents: 4590 }]);
  });

  it('lançamento anterior ao saldo informado não muda o saldo', async () => {
    const yesterday = addDays(today, -1);
    await call('post', '/transactions')
      .send(expense({ date: yesterday }))
      .expect(201);
    expect((await call('get', '/accounts')).body).toMatchObject([
      { balanceCents: 100_000, balanceDate: today },
    ]);
    const month = yesterday.slice(0, 7);
    const list = await call('get', `/transactions?month=${month}`);
    expect(list.body).toHaveLength(1);
  });

  it('400 para null ao editar', async () => {
    const { body } = (await call('post', '/transactions').send(expense())) as {
      body: { id: string };
    };
    await call('patch', `/transactions/${body.id}`)
      .send({ amountCents: null })
      .expect(400);
    await call('patch', `/accounts/${accountId}`)
      .send({ name: null })
      .expect(400);
  });

  it('400 para Idempotency-Key que não é UUID', () =>
    call('post', '/transactions')
      .set('Idempotency-Key', 'abc')
      .send(expense())
      .expect(400));

  it('edita e exclui um lançamento', async () => {
    const { body } = (await call('post', '/transactions').send(expense())) as {
      body: unknown;
    };
    const { id } = body as { id: string };
    const edited = await call('patch', `/transactions/${id}`)
      .send({ amountCents: 5000 })
      .expect(200);
    expect(edited.body).toEqual({ id, ...expense({ amountCents: 5000 }) });
    await call('delete', `/transactions/${id}`).expect(204);
    await call('delete', `/transactions/${id}`).expect(404);
  });

  it('um usuário não vê nem altera os dados de outro', async () => {
    const { body } = (await call('post', '/transactions').send(expense())) as {
      body: unknown;
    };
    const { id } = body as { id: string };
    const other = await newUser();

    expect((await call('get', '/accounts', other)).body).toEqual([]);
    expect((await call('get', '/transactions', other)).body).toEqual([]);
    await call('patch', `/transactions/${id}`, other)
      .send({ amountCents: 1 })
      .expect(404);
    await call('delete', `/transactions/${id}`, other).expect(404);
    await call('patch', `/accounts/${accountId}`, other)
      .send({ name: 'x' })
      .expect(404);
    await call('delete', `/accounts/${accountId}`, other).expect(404);
    await call('post', '/transactions', other).send(expense()).expect(404);

    const otherAccount = await newAccount(other);
    await call('patch', `/transactions/${id}`)
      .send({ accountId: otherAccount })
      .expect(404);
  });

  it('não exclui conta com lançamentos', async () => {
    await call('post', '/transactions').send(expense());
    await call('delete', `/accounts/${accountId}`).expect(409);
    const empty = await newAccount();
    await call('delete', `/accounts/${empty}`).expect(204);
  });

  it.each([
    { amountCents: 0 },
    { amountCents: 1.5 },
    { date: '2026-02-30' },
    { category: 'inventada' },
    { nature: 'divida' },
    { description: ' ' },
  ])('400 para %j', (bad) =>
    call('post', '/transactions').send(expense(bad)).expect(400),
  );

  it('resume o mês por categoria', async () => {
    await call('post', '/transactions').send(expense());
    await call('post', '/transactions').send(expense({ category: 'lazer' }));
    await call('post', '/transactions').send(expense());
    const { body } = (await call('get', '/summary/monthly').expect(200)) as {
      body: unknown;
    };
    expect(body).toMatchObject({
      incomeCents: 0,
      expenseCents: 13770,
      byCategory: [
        { category: 'mercado', totalCents: 9180 },
        { category: 'lazer', totalCents: 4590 },
      ],
    });
  });

  it('livre até o salário desconta gastos agendados e ignora renda futura', async () => {
    const before = await call('get', '/summary/available').expect(200);
    expect(before.body).toMatchObject({ payday: null, untilPayday: null });

    // Salário daqui a uns 15 dias, para sempre haver um dia de folga no meio.
    const payday = Number(addDays(today, 15).slice(8));
    await call('patch', '/me/settings').send({ payday }).expect(204);
    const tomorrow = addDays(today, 1);
    await call('post', '/transactions').send(
      expense({ date: tomorrow, amountCents: 10_000 }),
    );
    await call('post', '/transactions').send(
      expense({ date: tomorrow, nature: 'renda', amountCents: 99_999 }),
    );
    // No próprio dia do salário conta; no dia seguinte, não.
    const paydayDate = nextPayday(today, payday);
    await call('post', '/transactions').send(
      expense({ date: paydayDate, amountCents: 5_000 }),
    );
    await call('post', '/transactions').send(
      expense({ date: addDays(paydayDate, 1), amountCents: 7_000 }),
    );
    const { body } = (await call('get', '/summary/available').expect(200)) as {
      body: unknown;
    };
    expect(body).toMatchObject({
      balanceCents: 100_000,
      untilPayday: {
        date: paydayDate,
        scheduledCents: 15_000,
        availableCents: 85_000,
      },
    });
  });

  it('lançamento rápido devolve rascunho e não grava', async () => {
    const { body } = (await call('post', '/transactions/quick')
      .send({ text: '45,90 mercado' })
      .expect(200)) as { body: unknown };
    expect(body).toMatchObject({ amountCents: 4590, category: 'mercado' });
    expect((await call('get', '/transactions')).body).toEqual([]);
    await call('post', '/transactions/quick')
      .send({ text: 'mercado' })
      .expect(422);
  });
});
