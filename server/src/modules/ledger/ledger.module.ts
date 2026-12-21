import { Module } from '@nestjs/common';
import { IdentityModule } from '../identity/identity.module';
import {
  LEDGER_REPOSITORY,
  type LedgerRepository,
} from './application/ledger.repository';
import { LedgerService } from './application/ledger.service';
import { LedgerController } from './infra/ledger.controller';
import { PostgresLedgerRepository } from './infra/postgres-ledger.repository';

@Module({
  imports: [IdentityModule],
  controllers: [LedgerController],
  providers: [
    { provide: LEDGER_REPOSITORY, useClass: PostgresLedgerRepository },
    {
      provide: LedgerService,
      inject: [LEDGER_REPOSITORY],
      useFactory: (ledger: LedgerRepository) => new LedgerService(ledger),
    },
  ],
})
export class LedgerModule {}
