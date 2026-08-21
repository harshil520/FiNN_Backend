import { Controller, Get, UseGuards } from '@nestjs/common';
import { SavingsLedgerService } from './savings-ledger.service';
import { SupabaseAuthGuard } from '../../common/guards/auth.guard';
import { CurrentUser, AuthenticatedUser } from '../../common/decorators/current-user.decorator';

@Controller('savings-ledger')
@UseGuards(SupabaseAuthGuard)
export class SavingsLedgerController {
  constructor(private readonly savingsLedgerService: SavingsLedgerService) {}

  @Get()
  async listEntries(@CurrentUser() user: AuthenticatedUser) {
    return this.savingsLedgerService.listEntries(user.id, user.token);
  }
}
