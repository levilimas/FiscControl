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
    '48213957',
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
