import {
  EmailInUseError,
  InvalidCredentialsError,
  InvalidPasswordError,
  InvalidSessionError,
  WrongPasswordError,
} from '../domain/errors';
import type { User } from '../domain/user';
import {
  ChangePassword,
  Login,
  RefreshSession,
  RegisterUser,
  StartSession,
} from './auth.service';
import type { PasswordHasher, TokenIssuer } from './ports/security';
import type { SessionRepository } from './ports/session.repository';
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
  const createSession = jest
    .fn<Promise<boolean>, Parameters<SessionRepository['create']>>()
    .mockResolvedValue(true);
  const changePassword = jest
    .fn<Promise<boolean>, Parameters<SessionRepository['changePassword']>>()
    .mockResolvedValue(true);
  const rotate = jest.fn<Promise<{ userId: string } | null>, []>();
  const sessions: SessionRepository = {
    create: createSession,
    changePassword,
    rotate,
    revokeByTokenHash: jest.fn(),
  };
  const clock = { now: () => new Date('2026-12-15T12:00:00Z') };
  const start = new StartSession(sessions, tokens, clock);
  return {
    stored,
    createSession,
    changePassword,
    rotate,
    verifiedAgainst,
    register: new RegisterUser(users, hasher, start),
    login: new Login(users, hasher, start),
    change: new ChangePassword(users, sessions, hasher, tokens, clock),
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
    expect(t.createSession).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'u1', passwordHash: 'hashed:senha-boa' }),
      { hash: 'sha', expiresAt: new Date('2026-12-22T12:00:00Z') },
    );
  });

  it('recusa e-mail repetido com outra caixa', async () => {
    const t = setup();
    await t.register.execute(ana);
    await expect(
      t.register.execute({ ...ana, email: 'ANA@exemplo.test' }),
    ).rejects.toThrow(EmailInUseError);
  });

  it.each(['curta', 'ã'.repeat(37), 'senha123', 'ana@exemplo.test'])(
    'recusa a senha %p',
    async (password) => {
      const t = setup();
      await expect(t.register.execute({ ...ana, password })).rejects.toThrow(
        InvalidPasswordError,
      );
      expect(t.stored).toHaveLength(0);
    },
  );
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

describe('Login e troca de senha', () => {
  it('quem já tem senha fraca continua entrando', async () => {
    const t = setup();
    await t.register.execute(ana);
    t.stored[0].passwordHash = 'hashed:12345678';
    await expect(
      t.login.execute({ ...ana, password: '12345678' }),
    ).resolves.toBeDefined();
  });

  it('recusa o login se a senha mudou depois da verificação', async () => {
    const t = setup();
    await t.register.execute(ana);
    t.createSession.mockResolvedValue(false);
    await expect(t.login.execute(ana)).rejects.toThrow(InvalidCredentialsError);
  });
});

describe('ChangePassword', () => {
  const input = {
    userId: 'u1',
    currentPassword: ana.password,
    newPassword: 'girafa-azul',
  };

  it('troca o hash verificado e devolve a sessão nova', async () => {
    const t = setup();
    await t.register.execute(ana);
    await expect(t.change.execute(input)).resolves.toEqual({
      accessToken: 'access:u1',
      refreshToken: 'raw',
    });
    expect(t.changePassword).toHaveBeenCalledWith(
      {
        userId: 'u1',
        currentHash: 'hashed:senha-boa',
        newHash: 'hashed:girafa-azul',
      },
      { hash: 'sha', expiresAt: new Date('2026-12-22T12:00:00Z') },
      new Date('2026-12-15T12:00:00Z'),
    );
  });

  it.each([
    ['senha atual errada', { currentPassword: 'errada' }, WrongPasswordError],
    ['senha nova comum', { newPassword: 'senha123' }, InvalidPasswordError],
    [
      'senha nova igual ao e-mail',
      { newPassword: ana.email },
      InvalidPasswordError,
    ],
    ['usuário que não existe', { userId: 'u2' }, InvalidSessionError],
  ])('recusa %s sem trocar nada', async (_, change, error) => {
    const t = setup();
    await t.register.execute(ana);
    await expect(t.change.execute({ ...input, ...change })).rejects.toThrow(
      error,
    );
    expect(t.changePassword).not.toHaveBeenCalled();
  });

  it('recusa quando outra troca terminou antes', async () => {
    const t = setup();
    await t.register.execute(ana);
    t.changePassword.mockResolvedValue(false);
    await expect(t.change.execute(input)).rejects.toThrow(WrongPasswordError);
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
