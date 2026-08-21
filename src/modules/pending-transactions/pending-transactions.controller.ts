import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { PendingTransactionsService } from './pending-transactions.service';
import { CreatePendingTransactionsDto } from './dto/create-pending-transaction.dto';
import { UpdatePendingTransactionDto } from './dto/update-pending-transaction.dto';
import { SettlePendingDto } from './dto/settle-pending.dto';
import { SupabaseAuthGuard } from '../../common/guards/auth.guard';
import { CurrentUser, AuthenticatedUser } from '../../common/decorators/current-user.decorator';

@Controller('pending-transactions')
@UseGuards(SupabaseAuthGuard)
export class PendingTransactionsController {
  constructor(private readonly pendingService: PendingTransactionsService) {}

  @Get()
  async listPending(@CurrentUser() user: AuthenticatedUser) {
    return this.pendingService.listPending(user.id, user.token);
  }

  @Get(':id')
  async getPending(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.pendingService.getPending(user.id, id, user.token);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async createPending(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreatePendingTransactionsDto,
  ) {
    return this.pendingService.createPending(user.id, dto, user.token);
  }

  @Patch(':id')
  async updatePending(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdatePendingTransactionDto,
  ) {
    return this.pendingService.updatePending(user.id, id, dto, user.token);
  }

  @Delete(':id')
  async deletePending(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.pendingService.deletePending(user.id, id, user.token);
  }

  @Delete('groups/:groupId')
  async deleteSplitGroup(
    @CurrentUser() user: AuthenticatedUser,
    @Param('groupId') groupId: string,
  ) {
    return this.pendingService.deleteSplitGroup(user.id, groupId, user.token);
  }

  @Post(':id/settle')
  @HttpCode(HttpStatus.OK)
  async settlePayment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: SettlePendingDto,
  ) {
    return this.pendingService.settlePayment(user.id, id, dto, user.token);
  }
}
