import { DomainError } from '../../../shared/domain-error';

export const NATURES = ['renda', 'gasto'] as const;
export type Nature = (typeof NATURES)[number];

export const CATEGORIES = [
  'mercado',
  'alimentacao',
  'transporte',
  'moradia',
  'saude',
  'lazer',
  'compras',
  'educacao',
  'assinaturas',
  'renda',
  'sem-categoria',
] as const;
export type Category = (typeof CATEGORIES)[number];

/** R$ 1 bilhão: mantém qualquer soma dentro do inteiro seguro do JavaScript. */
export const MAX_CENTS = 100_000_000_000;

export interface Account {
  id: string;
  name: string;
  initialBalanceCents: number;
  /** Dia em que o saldo inicial foi informado, AAAA-MM-DD. */
  balanceDate: string;
  /**
   * Saldo inicial mais os lançamentos de balanceDate até hoje. Os anteriores já
   * estavam no saldo que a pessoa copiou do banco.
   */
  balanceCents: number;
}

export interface TransactionInput {
  accountId: string;
  nature: Nature;
  amountCents: number;
  description: string;
  category: Category;
  /** AAAA-MM-DD */
  date: string;
}

export interface Transaction extends TransactionInput {
  id: string;
}

export class NotFoundError extends DomainError {
  readonly code = 'not-found';
}

export class AccountInUseError extends DomainError {
  readonly code = 'account-in-use';
  constructor() {
    super('Esta conta tem lançamentos. Exclua os lançamentos antes');
  }
}

export class IdempotencyKeyReusedError extends DomainError {
  readonly code = 'idempotency-key-reused';
  constructor() {
    super(
      'O lançamento já tinha sido salvo com os dados anteriores. Feche e edite pela lista',
    );
  }
}

export class UnreadableEntryError extends DomainError {
  readonly code = 'unreadable-entry';
  constructor() {
    super('Não achei o valor. Tente algo como "45,90 mercado"');
  }
}
