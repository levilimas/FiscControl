/** Palavras que, sozinhas ou com um número previsível, caem nas primeiras tentativas. */
const COMMON = new Set(
  `senha minhasenha novasenha suasenha senhasenha mudar mudarsenha trocar
  trocarsenha teste testeteste usuario acesso entrar bemvindo admin
  administrador computador internet fisccontrol
  password passwordpassword pass passw mypassword newpassword welcome letmein
  login user changeme secret master iloveyou princess sunshine football baseball
  superman batman pokemon dragon monkey shadow starwars computer whatever trustno
  amor meuamor teamo euteamo familia felicidade saudade princesa
  deus deusefiel deusemais jesus jesuscristo jesusteama
  brasil futebol flamengo corinthians palmeiras saopaulo santos vasco gremio
  cruzeiro internacional botafogo fluminense
  qazwsx qazwsxedc zaqwsx zaqxsw asdfghjklc
  gabriel matheus mateus lucas pedro joao maria ana julia leticia larissa
  amanda bruna bruno camila carlos daniel eduardo felipe fernanda fernando
  guilherme gustavo isabela juliana leonardo marcos mariana miguel rafael
  rafaela rodrigo vitor vitoria michael charlie naruto`.split(/\s+/),
);

/** Fileiras do teclado, alfabeto e dígitos, com o zero nas duas pontas. */
const ROWS = [
  '01234567890',
  'abcdefghijklmnopqrstuvwxyz',
  'qwertyuiopasdfghjklzxcvbnm',
].flatMap((row) => [row, [...row].reverse().join('')]);

const isSequence = (text: string) => ROWS.some((row) => row.includes(text));

/** "aaaaaaaa", "abababab", "12341234": um trecho de até 4 caracteres repetido. */
const isRepetition = (text: string) =>
  [1, 2, 3, 4].some(
    (size) =>
      text.length >= size * 2 &&
      [...text].every((char, i, all) => i < size || char === all[i - size]),
  );

const isTrivial = (text: string) =>
  COMMON.has(text) || isSequence(text) || isRepetition(text);

/** "Senha@123", "brasil2026", "1q2w3e4r": palavra óbvia mais número óbvio. */
function isTrivialWordWithNumber(text: string): boolean {
  const letters = text.replace(/[^a-z]/g, '');
  const digits = text.replace(/\D/g, '');
  // Com mais símbolos que isso, eles deixam de ser enfeite.
  if (text.length - letters.length - digits.length > 3) return false;
  const shortNumber = letters.length >= 3 && digits.length <= 4;
  return isTrivial(letters) && (shortNumber || isTrivial(digits));
}

const LOOKALIKES: Record<string, string> = {
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '@': 'a',
  $: 's',
};

/** "P@ssw0rd123" vira "password123"; o número do final fica como está. */
function undoLookalikes(text: string): string {
  const stem = text.replace(/[^a-z]+$/, '');
  return (
    stem.replace(/[01345@$]/g, (char) => LOOKALIKES[char]) +
    text.slice(stem.length)
  );
}

export function isCommonPassword(password: string): boolean {
  const text = password.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  return (
    // Data, telefone, CPF ou desenho no teclado numérico.
    /^\d{1,11}$/.test(text) ||
    isRepetition(text) ||
    isTrivialWordWithNumber(text) ||
    isTrivialWordWithNumber(undoLookalikes(text))
  );
}
