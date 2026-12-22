import { InvalidPasswordError } from './errors';
import { assertValidPassword } from './user';

const email = 'ana.souza@exemplo.test';

describe('assertValidPassword', () => {
  it.each([
    '12345678',
    '87654321',
    '1234567890',
    '0987654321',
    '12345678910',
    'aaaaaaaa',
    '--------',
    'abababab',
    '12341234',
    'abcdefgh',
    'qwertyuiop',
    'asdfghjklç',
    'abcd1234',
    'qwerty123',
    'a12345678',
    '1q2w3e4r',
    '1qaz2wsx',
    'password',
    'PASSWORD1',
    'P@ssw0rd123',
    'senha123',
    'S3nha123',
    'Senha@123',
    'senha2026',
    '123senha',
    'mudar123',
    'Flamengo10',
    'corinthians',
    'Deus é fiel',
    'brasil2026!',
    'família123',
  ])('recusa a senha comum %p', (password) => {
    expect(() => assertValidPassword(password, email)).toThrow(
      InvalidPasswordError,
    );
  });

  it.each([email, 'Ana.Souza@Exemplo.TEST', 'ana.souza', 'ANA.SOUZA'])(
    'recusa a senha %p, tirada do e-mail',
    (password) => {
      expect(() => assertValidPassword(password, email)).toThrow(/e-mail/);
    },
  );

  it.each([
    'uma-senha-boa',
    'senha-boa',
    'girafa azul danca',
    'flamengo ganhou de novo',
    'xkqvmzpt',
    'x7#kq!2$',
    'tapioca2938',
    'ã'.repeat(3) + 'bcxyzw',
  ])('aceita %p, sem exigir mistura de caracteres', (password) => {
    expect(() => assertValidPassword(password, email)).not.toThrow();
  });

  it.each(['curta', 'ã'.repeat(37)])('recusa o tamanho de %p', (password) => {
    expect(() => assertValidPassword(password, email)).toThrow(
      InvalidPasswordError,
    );
  });
});

describe('assertValidPassword, achados da revisão', () => {
  it.each([
    'gabriel123',
    'vitoria10',
    '147852369',
    '01011990',
    '48213957',
    '11987654321',
    'anasouza',
    'Ana.Souza1',
  ])('recusa %s', (password) => {
    expect(() => assertValidPassword(password, 'ana.souza@x.test')).toThrow(
      InvalidPasswordError,
    );
  });

  it.each(['ana souza e o girassol', '830174659201', 'gabriel no telhado'])(
    'aceita %s',
    (password) => {
      expect(() =>
        assertValidPassword(password, 'ana.souza@x.test'),
      ).not.toThrow();
    },
  );
});
