import { Module } from '@nestjs/common';
import { AssetsController } from './assets.controller';
import { AssetsService } from './assets.service';
import { BalanceModule } from '../balance/balance.module';
import { LoansModule } from '../loans/loans.module';

@Module({
  imports: [BalanceModule, LoansModule],
  controllers: [AssetsController],
  providers: [AssetsService],
  exports: [AssetsService],
})
export class AssetsModule {}
