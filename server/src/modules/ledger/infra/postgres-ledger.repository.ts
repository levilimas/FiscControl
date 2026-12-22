import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { DataSource, QueryFailedError } from 'typeorm';
import type {
  CategoryTotal,
  LedgerRepository,
} from '../application/ledger.repository';
import {
  AccountInUseError,
  IdempotencyKeyReusedError,
  NotFoundError,
  type Account,
  type Transaction,
  type TransactionInput,
} from '../domain/ledger';

// O driver devolve bigint como texto; MAX_CENTS garante a conversão exata.
type Row<T, K extends keyof T> = Omit<T, K> & Record<K, string>;

const COLUMNS = `id, account_id AS "accountId", nature,
  amount_cents AS "amountCents", description, category, date::text AS date`;

const toTransaction = (row: Row<Transaction, 'amountCents'>): Transaction => ({
  ...row,
  amountCents: Number(row.amountCents),
});

const isForeignKeyError = (error: unknown) =>
  error instanceof QueryFailedError &&
  (error.driverError as { code?: string }).code === '23503';

@Injectable()
export class PostgresLedgerRepository implements LedgerRepository {
  constructor(private readonly dataSource: DataSource) {}

  /** UPDATE e DELETE com RETURNING voltam do TypeORM como [linhas, total]. */
  private async write<T>(sql: string, params: unknown[]): Promise<T[]> {
    const [rows] = await this.dataSource.query<[T[], number]>(sql, params);
    return rows;
  }

  async accounts(userId: string, today: string): Promise<Account[]> {
    const rows = await this.dataSource.query<
      Row<Account, 'initialBalanceCents' | 'balanceCents'>[]
    >(
      `SELECT a.id, a.name, a.initial_balance_cents AS "initialBalanceCents",
              a.balance_date::text AS "balanceDate",
              a.initial_balance_cents + COALESCE(SUM(
                CASE t.nature WHEN 'renda' THEN t.amount_cents
                              ELSE -t.amount_cents END), 0) AS "balanceCents"
         FROM accounts a
         LEFT JOIN transactions t ON t.account_id = a.id
              AND t.date BETWEEN a.balance_date AND $2
        WHERE a.user_id = $1
        GROUP BY a.id
        ORDER BY a.created_at, a.id`,
      [userId, today],
    );
    return rows.map((row) => ({
      ...row,
      initialBalanceCents: Number(row.initialBalanceCents),
      balanceCents: Number(row.balanceCents),
    }));
  }

  async createAccount(
    userId: string,
    input: { name: string; initialBalanceCents: number; balanceDate: string },
  ) {
    const id = randomUUID();
    await this.dataSource.query(
      `INSERT INTO accounts (id, user_id, name, initial_balance_cents, balance_date)
       VALUES ($1, $2, $3, $4, $5)`,
      [id, userId, input.name, input.initialBalanceCents, input.balanceDate],
    );
    return id;
  }

  async updateAccount(
    userId: string,
    id: string,
    input: { name: string; initialBalanceCents: number },
  ) {
    const rows = await this.write(
      `UPDATE accounts SET name = $3, initial_balance_cents = $4
        WHERE user_id = $1 AND id = $2 RETURNING id`,
      [userId, id, input.name, input.initialBalanceCents],
    );
    return rows.length > 0;
  }

  async deleteAccount(userId: string, id: string) {
    try {
      const rows = await this.write(
        `DELETE FROM accounts WHERE user_id = $1 AND id = $2 RETURNING id`,
        [userId, id],
      );
      return rows.length > 0;
    } catch (error) {
      throw isForeignKeyError(error) ? new AccountInUseError() : error;
    }
  }

  async transactions(userId: string, start: string, end: string) {
    const rows = await this.dataSource.query<Row<Transaction, 'amountCents'>[]>(
      `SELECT ${COLUMNS} FROM transactions
        WHERE user_id = $1 AND date >= $2 AND date < $3
        ORDER BY transactions.date DESC, created_at DESC, id`,
      [userId, start, end],
    );
    return rows.map(toTransaction);
  }

  async transaction(userId: string, id: string) {
    const rows = await this.dataSource.query<Row<Transaction, 'amountCents'>[]>(
      `SELECT ${COLUMNS} FROM transactions WHERE user_id = $1 AND id = $2`,
      [userId, id],
    );
    return rows.length ? toTransaction(rows[0]) : null;
  }

  async createTransaction(
    userId: string,
    input: TransactionInput,
    idempotencyKey: string | null,
  ) {
    try {
      let rows = await this.dataSource.query<Row<Transaction, 'amountCents'>[]>(
        `INSERT INTO transactions (id, user_id, account_id, nature,
           amount_cents, description, category, date, idempotency_key)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (user_id, idempotency_key) DO NOTHING
         RETURNING ${COLUMNS}`,
        [randomUUID(), userId, ...this.values(input), idempotencyKey],
      );
      if (!rows.length) {
        rows = await this.dataSource.query(
          `SELECT ${COLUMNS} FROM transactions
            WHERE user_id = $1 AND idempotency_key = $2`,
          [userId, idempotencyKey],
        );
        const saved = this.values(toTransaction(rows[0]));
        if (this.values(input).some((value, i) => value !== saved[i])) {
          throw new IdempotencyKeyReusedError();
        }
      }
      return toTransaction(rows[0]);
    } catch (error) {
      throw this.unknownAccount(error);
    }
  }

  async updateTransaction(userId: string, id: string, input: TransactionInput) {
    try {
      const rows = await this.write<Row<Transaction, 'amountCents'>>(
        `UPDATE transactions SET account_id = $3, nature = $4,
           amount_cents = $5, description = $6, category = $7, date = $8
          WHERE user_id = $1 AND id = $2 RETURNING ${COLUMNS}`,
        [userId, id, ...this.values(input)],
      );
      return rows.length ? toTransaction(rows[0]) : null;
    } catch (error) {
      throw this.unknownAccount(error);
    }
  }

  async deleteTransaction(userId: string, id: string) {
    const rows = await this.write(
      `DELETE FROM transactions WHERE user_id = $1 AND id = $2 RETURNING id`,
      [userId, id],
    );
    return rows.length > 0;
  }

  async totals(userId: string, start: string, end: string) {
    const rows = await this.dataSource.query<
      Row<CategoryTotal, 'totalCents'>[]
    >(
      `SELECT nature, category, SUM(amount_cents) AS "totalCents"
         FROM transactions
        WHERE user_id = $1 AND date >= $2 AND date < $3
        GROUP BY nature, category
        ORDER BY SUM(amount_cents) DESC`,
      [userId, start, end],
    );
    return rows.map((r) => ({ ...r, totalCents: Number(r.totalCents) }));
  }

  async payday(userId: string) {
    const rows = await this.dataSource.query<{ payday: number }[]>(
      `SELECT payday FROM ledger_settings WHERE user_id = $1`,
      [userId],
    );
    return rows[0]?.payday ?? null;
  }

  async setPayday(userId: string, payday: number) {
    await this.dataSource.query(
      `INSERT INTO ledger_settings (user_id, payday) VALUES ($1, $2)
       ON CONFLICT (user_id) DO UPDATE SET payday = EXCLUDED.payday`,
      [userId, payday],
    );
  }

  private values(input: TransactionInput) {
    return [
      input.accountId,
      input.nature,
      input.amountCents,
      input.description,
      input.category,
      input.date,
    ];
  }

  private unknownAccount(error: unknown) {
    return isForeignKeyError(error)
      ? new NotFoundError('Conta não encontrada')
      : error;
  }
}
