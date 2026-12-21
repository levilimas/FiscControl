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

const AMOUNT =
  /(?<![\d.,])(r\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)(?![\d]|[.,]\d)/gi;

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

/** Lê frases como "45,90 mercado", "recebi 3.000 salário" e "uber 23 ontem". */
export function parseQuickEntry(text: string, today: string): QuickDraft {
  const matches = [...text.matchAll(AMOUNT)];
  // Em "2 pizzas 45,90", o valor é o que tem centavos ou R$.
  const amount = matches.find((m) => m[1] || /[.,]/.test(m[2])) ?? matches[0];
  const amountCents = amount ? toCents(amount[2]) : 0;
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
    .replace(/(^|\s)(ontem|hoje|reais|real)(?=\s|$)/gi, ' ')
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
    date: /\bontem\b/.test(normalized) ? addDays(today, -1) : today,
  };
}
