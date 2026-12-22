import { MigrationInterface, QueryRunner } from 'typeorm';

/** O dia em que o saldo inicial foi informado. */
export class AddBalanceDate1797901200000 implements MigrationInterface {
  name = 'AddBalanceDate1797901200000';

  public async up(q: QueryRunner): Promise<void> {
    // O default atende a versão anterior da API, no ar enquanto o deploy roda.
    await q.query(`
      ALTER TABLE accounts ADD COLUMN balance_date date NOT NULL
        DEFAULT (now() AT TIME ZONE 'America/Sao_Paulo')::date
    `);
    await q.query(`
      UPDATE accounts
         SET balance_date = (created_at AT TIME ZONE 'America/Sao_Paulo')::date
    `);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE accounts DROP COLUMN balance_date`);
  }
}
