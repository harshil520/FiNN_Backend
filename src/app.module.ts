import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { configuration } from './config/configuration';
import { SupabaseModule } from './infrastructure/supabase/supabase.module';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { CategoriesModule } from './modules/categories/categories.module';
import { BalanceModule } from './modules/balance/balance.module';
import { TransactionsModule } from './modules/transactions/transactions.module';
import { BudgetsModule } from './modules/budgets/budgets.module';
import { GoalsModule } from './modules/goals/goals.module';
import { LoansModule } from './modules/loans/loans.module';
import { SubscriptionsModule } from './modules/subscriptions/subscriptions.module';
import { PendingTransactionsModule } from './modules/pending-transactions/pending-transactions.module';
import { AssetsModule } from './modules/assets/assets.module';
import { EmergencyFundModule } from './modules/emergency-fund/emergency-fund.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { InsightsModule } from './modules/insights/insights.module';
import { SavingsLedgerModule } from './modules/savings-ledger/savings-ledger.module';
import { TimelineModule } from './modules/timeline/timeline.module';
import { ExportModule } from './modules/export/export.module';
import { AppController } from './app.controller';
import { AppService } from './app.service';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
    }),
    SupabaseModule,
    AuthModule,
    UsersModule,
    CategoriesModule,
    BalanceModule,
    TransactionsModule,
    BudgetsModule,
    GoalsModule,
    LoansModule,
    SubscriptionsModule,
    PendingTransactionsModule,
    AssetsModule,
    EmergencyFundModule,
    DashboardModule,
    InsightsModule,
    SavingsLedgerModule,
    TimelineModule,
    ExportModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
