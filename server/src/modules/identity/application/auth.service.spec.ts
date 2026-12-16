import {
  EmailInUseError,
  InvalidCredentialsError,
  InvalidPasswordError,
  InvalidSessionError,
} from '../domain/errors';
import type { User } from '../domain/user';
import {
  Login,
  RefreshSession,
  RegisterUser,
  StartSession,
} from './auth.service';
import type { PasswordHasher, TokenIssuer } from './ports/security';
import type {
  NewRefreshToken,
  SessionRepository,
} from './ports/session.repository';
import type { UserRepository } from './ports/user.repository';

function setup() {
  const stored: User[] = [];
  const users: UserRepository = {
    findByEmail: (email) =>
      Promise.resolve(stored.find((u) => u.email === email) ?? null),
    findById: (id) => Promise.resolve(stored.find((u) => u.id === id) ?? null),
    create: (input) => {
      const user = { ...input, id: 'u1', createdAt: new Date() };
      stored.push(user);
      return Promise.resolve(user);
    },
  };
  const verifiedAgainst: (string | null)[] = [];
  const hasher: PasswordHasher = {
    hash: (p) => Promise.resolve(`hashed:${p}`),
    verify: (p, h) => {
      verifiedAgainst.push(h);
      return Promise.resolve(h === `hashed:${p}`);
    },
  };
  const tokens: TokenIssuer = {
    accessToken: (id) => Promise.resolve(`access:${id}`),
    refreshToken: () => ({ token: 'raw', hash: 'sha' }),
    hashRefreshToken: () => 'sha',
  };
  const createSession = jest.fn<Promise<void>, [string, NewRefreshToken]>();
  const rotate = jest.fn<Promise<{ userId: string } | null>, []>();
  const sessions: SessionRepository = {
    create: createSession,
    rotate,
    revokeByTokenHash: jest.fn(),
  };
  const clock = { now: () => new Date('2026-12-15T12:00:00Z') };
  const start = new StartSession(sessions, tokens, clock);
  return {
    stored,
    createSession,
    rotate,
    verifiedAgainst,
    register: new RegisterUser(users, hasher, start),
    login: new Login(users, hasher, start),
    refresh: new RefreshSession(sessions, tokens, clock),
  };
}

const ana = { email: 'ana@exemplo.test', name: 'Ana', password: 'senha-boa' };

describe('RegisterUser', () => {
  it('normaliza o e-mail e não guarda a senha em claro', async () => {
    const t = setup();
    await t.register.execute({ ...ana, email: '  Ana@Exemplo.TEST ' });
    expect(t.stored[0].email).toBe('ana@exemplo.test');
    expect(t.stored[0].passwordHash).toBe('hashed:senha-boa');
  });

  it('persiste só o hash do refresh token, com validade de 7 dias', async () => {
    const t = setup();
    const { tokens } = await t.register.execute(ana);
    expect(tokens.refreshToken).toBe('raw');
    expect(t.createSession).toHaveBeenCalledWith('u1', {
      hash: 'sha',
      expiresAt: new Date('2026-12-22T12:00:00Z'),
    });
  });

  it('recusa e-mail repetido com outra caixa', async () => {
    const t = setup();
    await t.register.execute(ana);
    await expect(
      t.register.execute({ ...ana, email: 'ANA@exemplo.test' }),
    ).rejects.toThrow(EmailInUseError);
  });

  it.each(['curta', 'ã'.repeat(37)])('recusa a senha %p', async (password) => {
    const t = setup();
    await expect(t.register.execute({ ...ana, password })).rejects.toThrow(
      InvalidPasswordError,
    );
    expect(t.stored).toHaveLength(0);
  });
});

describe('Login', () => {
  it('entra com a senha certa', async () => {
    const t = setup();
    await t.register.execute(ana);
    await expect(t.login.execute(ana)).resolves.toMatchObject({
      tokens: { accessToken: 'access:u1' },
    });
  });

  it('dá o mesmo erro para senha errada e para e-mail inexistente', async () => {
    const t = setup();
    await t.register.execute(ana);
    await expect(
      t.login.execute({ ...ana, password: 'errada123' }),
    ).rejects.toThrow(InvalidCredentialsError);
    await expect(
      t.login.execute({ ...ana, email: 'ninguem@exemplo.test' }),
    ).rejects.toThrow(InvalidCredentialsError);
  });

  it('verifica a senha mesmo quando o e-mail não existe', async () => {
    const t = setup();
    await t.login.execute(ana).catch(() => undefined);
    expect(t.verifiedAgainst).toEqual([null]);
  });
});

describe('RefreshSession', () => {
  it('recusa sem token, sem tocar no repositório', async () => {
    const t = setup();
    await expect(t.refresh.execute(undefined)).rejects.toThrow(
      InvalidSessionError,
    );
    expect(t.rotate).not.toHaveBeenCalled();
  });

  it('recusa quando o repositório não rotaciona', async () => {
    const t = setup();
    t.rotate.mockResolvedValue(null);
    await expect(t.refresh.execute('raw')).rejects.toThrow(InvalidSessionError);
  });
});
