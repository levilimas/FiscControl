import type { Account, Transaction, TransactionInput } from '../domain/ledger';

export const LEDGER_REPOSITORY = Symbol('LedgerRepository');

export interface CategoryTotal {
  nature: string;
  category: string;
  totalCents: number;
}

export interface LedgerRepository {
  accounts(userId: string, today: string): Promise<Account[]>;
  createAccount(
    userId: string,
    input: { name: string; initialBalanceCents: number; balanceDate: string },
  ): Promise<string>;
  /** Devolve false se a conta não é do usuário. */
  updateAccount(
    userId: string,
    id: string,
    input: { name: string; initialBalanceCents: number },
  ): Promise<boolean>;
  /** Lança AccountInUseError se houver lançamentos. */
  deleteAccount(userId: string, id: string): Promise<boolean>;

  transactions(
    userId: string,
    start: string,
    end: string,
  ): Promise<Transaction[]>;
  transaction(userId: string, id: string): Promise<Transaction | null>;
  /**
   * Mesma chave de idempotência devolve o lançamento já gravado, ou lança
   * IdempotencyKeyReusedError se os dados forem outros.
   */
  createTransaction(
    userId: string,
    input: TransactionInput,
    idempotencyKey: string | null,
  ): Promise<Transaction>;
  updateTransaction(
    userId: string,
    id: string,
    input: TransactionInput,
  ): Promise<Transaction | null>;
  deleteTransaction(userId: string, id: string): Promise<boolean>;

  totals(userId: string, start: string, end: string): Promise<CategoryTotal[]>;
  payday(userId: string): Promise<number | null>;
  setPayday(userId: string, payday: number): Promise<void>;
}
