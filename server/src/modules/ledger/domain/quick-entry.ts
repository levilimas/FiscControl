import { addDays } from './calendar';
import {
  MAX_CENTS,
  UnreadableEntryError,
  type Category,
  type Nature,
} from './ledger';

export interface QuickDraft {
  nature: Nature;
  amountCents: number;
  description: string;
  category: Category;
  date: string;
}

const KEYWORDS: [Category, RegExp][] = [
  ['mercado', /\b(mercado|supermercado|feira|hortifruti|acougue|atacadao)\b/],
  [
    'alimentacao',
    /\b(ifood|restaurante|almoco|jantar|lanche|padaria|cafe|pizza|bar)\b/,
  ],
  [
    'transporte',
    /\b(uber|99|taxi|gasolina|combustivel|onibus|metro|estacionamento|pedagio)\b/,
  ],
  [
    'moradia',
    /\b(aluguel|condominio|luz|energia|agua|internet|gas|iptu|diarista)\b/,
  ],
  [
    'saude',
    /\b(farmacia|remedio|medico|dentista|consulta|exame|academia|psicologo|terapia)\b/,
  ],
  ['assinaturas', /\b(netflix|spotify|assinatura|prime|disney|youtube)\b/],
  ['educacao', /\b(curso|escola|faculdade|livro|livros|mensalidade)\b/],
  ['lazer', /\b(cinema|show|viagem|jogo|festa|passeio)\b/],
  ['compras', /\b(roupa|sapato|tenis|amazon|shopee|presente)\b/],
];

// Grupos: R$, número, "mil" e o resto de "2 mil e 500".
const AMOUNT =
  /(?<![\d.,])(r\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)(?!\d|[.,]\d)(\s*mil(?![\p{L}\d])(?:\s+e\s+(\d{1,3})(?!\d|[.,]\d))?)?/giu;

const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

function toCents(raw: string): number {
  const thousands = /^\d{1,3}(\.\d{3})+(,|$)/.test(raw);
  const [reais, cents = ''] = (thousands ? raw.replaceAll('.', '') : raw)
    .replace('.', ',')
    .split(',');
  return Number(reais) * 100 + Number(cents.padEnd(2, '0'));
}

const centsOf = ([, , number, mil, rest]: RegExpExecArray) =>
  mil ? toCents(number) * 1000 + Number(rest ?? 0) * 100 : toCents(number);

/** Em "2 pizzas por 50 reais", o valor é o 50: vale a pista mais forte. */
function findAmount(text: string): RegExpExecArray | undefined {
  const matches = [...text.matchAll(AMOUNT)];
  const before = (m: RegExpExecArray) => text.slice(0, m.index);
  const after = (m: RegExpExecArray) => text.slice(m.index + m[0].length);
  return (
    matches.find((m) => m[1] || /^\s*(reais|real)\b/i.test(after(m))) ??
    matches.find((m) => /[.,]/.test(m[2])) ??
    matches.find((m) => /\bpor\s+$/i.test(before(m))) ??
    // Sem pista, o maior: quantidade costuma ser menor que preço.
    matches.sort((a, b) => centsOf(b) - centsOf(a))[0]
  );
}

function entryDate(normalized: string, today: string): string {
  if (/\b(anteontem|antes\s+de\s+ontem)\b/.test(normalized)) {
    return addDays(today, -2);
  }
  return /\bontem\b/.test(normalized) ? addDays(today, -1) : today;
}

/** Lê frases como "45,90 mercado", "recebi 3.000 salário" e "uber 23 ontem". */
export function parseQuickEntry(text: string, today: string): QuickDraft {
  const amount = findAmount(text);
  const amountCents = amount ? centsOf(amount) : 0;
  if (!amount || amountCents <= 0 || amountCents > MAX_CENTS) {
    throw new UnreadableEntryError();
  }

  const normalized = plain(text);
  const spent = /\b(paguei|gastei|comprei)\b/.test(normalized);
  const received =
    /^\s*\+|\b(recebi|ganhei|salario|freela|reembolso|renda)\b/.test(
      normalized,
    );
  const nature: Nature = received && !spent ? 'renda' : 'gasto';

  const rest =
    text.slice(0, amount.index) +
    ' ' +
    text.slice(amount.index + amount[0].length);
  const description = rest
    .replace(
      /(^|\s)(antes\s+de\s+ontem|anteontem|ontem|hoje|reais|real)(?=\s|$)/gi,
      ' ',
    )
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\+\s*/, '')
    .replace(/^(paguei|gastei|comprei|recebi|ganhei)(\s+|$)/i, '')
    .replace(/^(com|no|na|nos|nas|em|de|do|da|o|a)\s+/i, '')
    .replace(/\s+(com|no|na|em|de|do|da|por)$/i, '')
    .slice(0, 120)
    .trim();

  return {
    nature,
    amountCents,
    description: description
      ? description[0].toUpperCase() + description.slice(1)
      : nature === 'renda'
        ? 'Renda'
        : 'Gasto',
    category:
      nature === 'renda'
        ? 'renda'
        : (KEYWORDS.find(([, pattern]) =>
            pattern.test(plain(description)),
          )?.[0] ?? 'sem-categoria'),
    date: entryDate(normalized, today),
  };
}
