import { Module } from '@nestjs/common';
import { SavingsLedgerController } from './savings-ledger.controller';
import { SavingsLedgerService } from './savings-ledger.service';

@Module({
  controllers: [SavingsLedgerController],
  providers: [SavingsLedgerService],
  exports: [SavingsLedgerService],
})
export class SavingsLedgerModule {}
