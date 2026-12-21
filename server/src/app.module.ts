import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IdentityModule } from './modules/identity/identity.module';
import { LedgerModule } from './modules/ledger/ledger.module';
import { databaseOptions } from './shared/database/options';
import { ENV, type Env } from './shared/env';
import { EnvModule } from './shared/env.module';

@Module({
  imports: [
    EnvModule,
    TypeOrmModule.forRootAsync({
      inject: [ENV],
      useFactory: (env: Env) => databaseOptions(env.databaseUrl),
    }),
    IdentityModule,
    LedgerModule,
  ],
})
export class AppModule {}
