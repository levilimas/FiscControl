import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateLedger1797897600000 implements MigrationInterface {
  name = 'CreateLedger1797897600000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE rate_limits (
        key char(64) PRIMARY KEY,
        count integer NOT NULL,
        expires_at timestamptz NOT NULL
      )
    `);
    await q.query(`
      CREATE TABLE ledger_settings (
        user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        payday smallint NOT NULL CHECK (payday BETWEEN 1 AND 31)
      )
    `);
    await q.query(`
      CREATE TABLE accounts (
        id uuid PRIMARY KEY,
        user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        name varchar(60) NOT NULL,
        initial_balance_cents bigint NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (id, user_id)
      )
    `);
    await q.query(`CREATE INDEX accounts_user_id_idx ON accounts (user_id)`);
    // A chave composta impede lançamento na conta de outro usuário.
    await q.query(`
      CREATE TABLE transactions (
        id uuid PRIMARY KEY,
        user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        account_id uuid NOT NULL,
        nature varchar(20) NOT NULL CHECK (nature IN ('renda', 'gasto')),
        amount_cents bigint NOT NULL CHECK (amount_cents > 0),
        description varchar(120) NOT NULL,
        category varchar(30) NOT NULL,
        date date NOT NULL,
        idempotency_key uuid,
        created_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (user_id, idempotency_key),
        CONSTRAINT transactions_account_fkey FOREIGN KEY (account_id, user_id)
          REFERENCES accounts (id, user_id)
      )
    `);
    await q.query(
      `CREATE INDEX transactions_user_date_idx ON transactions (user_id, date)`,
    );
    await q.query(
      `CREATE INDEX transactions_account_idx ON transactions (account_id)`,
    );
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE transactions`);
    await q.query(`DROP TABLE accounts`);
    await q.query(`DROP TABLE ledger_settings`);
    await q.query(`DROP TABLE rate_limits`);
  }
}
