import type { DataSourceOptions } from 'typeorm';
import {
  RefreshTokenOrmEntity,
  SessionOrmEntity,
  UserOrmEntity,
} from '../../modules/identity/infra/typeorm/orm-entities';
import { CreateIdentity1797379200000 } from './migrations/1797379200000-create-identity';
import { CreateLedger1797897600000 } from './migrations/1797897600000-create-ledger';
import { AddBalanceDate1797901200000 } from './migrations/1797901200000-add-balance-date';

export function databaseOptions(url: string): DataSourceOptions {
  return {
    type: 'postgres',
    url,
    entities: [UserOrmEntity, SessionOrmEntity, RefreshTokenOrmEntity],
    migrations: [
      CreateIdentity1797379200000,
      CreateLedger1797897600000,
      AddBalanceDate1797901200000,
    ],
    synchronize: false,
    // Cada instância da função tem o próprio pool.
    extra: { max: 5 },
    installExtensions: false,
  };
}
