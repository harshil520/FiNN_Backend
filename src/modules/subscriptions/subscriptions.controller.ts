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
import { SubscriptionsService } from './subscriptions.service';
import { CreateSubscriptionDto } from './dto/create-subscription.dto';
import { UpdateSubscriptionDto } from './dto/update-subscription.dto';
import { RecordSubscriptionPaymentDto } from './dto/record-subscription-payment.dto';
import { SupabaseAuthGuard } from '../../common/guards/auth.guard';
import { CurrentUser, AuthenticatedUser } from '../../common/decorators/current-user.decorator';

@Controller('subscriptions')
@UseGuards(SupabaseAuthGuard)
export class SubscriptionsController {
  constructor(private readonly subscriptionsService: SubscriptionsService) {}

  @Post('process-due')
  @HttpCode(HttpStatus.OK)
  async processDue(@CurrentUser() user: AuthenticatedUser) {
    return this.subscriptionsService.processDueSubscriptions(user.id, user.token);
  }

  @Get('payments')
  async listPayments(@CurrentUser() user: AuthenticatedUser) {
    return this.subscriptionsService.listPayments(user.id, user.token);
  }

  @Get()
  async listSubscriptions(@CurrentUser() user: AuthenticatedUser) {
    return this.subscriptionsService.listSubscriptions(user.id, user.token);
  }

  @Get(':id')
  async getSubscription(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.subscriptionsService.getSubscription(user.id, id, user.token);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async createSubscription(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateSubscriptionDto,
  ) {
    return this.subscriptionsService.createSubscription(user.id, dto, user.token);
  }

  @Patch(':id')
  async updateSubscription(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateSubscriptionDto,
  ) {
    return this.subscriptionsService.updateSubscription(user.id, id, dto, user.token);
  }

  @Delete(':id')
  async deleteSubscription(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.subscriptionsService.deleteSubscription(user.id, id, user.token);
  }

  @Post(':id/payments')
  @HttpCode(HttpStatus.CREATED)
  async recordPayment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: RecordSubscriptionPaymentDto,
  ) {
    return this.subscriptionsService.recordPayment(user.id, id, dto, user.token);
  }
}
