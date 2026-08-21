import { Module } from '@nestjs/common';
import { PendingTransactionsController } from './pending-transactions.controller';
import { PendingTransactionsService } from './pending-transactions.service';
import { BalanceModule } from '../balance/balance.module';

@Module({
  imports: [BalanceModule],
  controllers: [PendingTransactionsController],
  providers: [PendingTransactionsService],
  exports: [PendingTransactionsService],
})
export class PendingTransactionsModule {}
