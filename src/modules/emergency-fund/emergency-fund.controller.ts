import {
  Controller,
  Get,
  Put,
  Post,
  Body,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { EmergencyFundService } from './emergency-fund.service';
import { UpsertEmergencyFundDto } from './dto/upsert-emergency-fund.dto';
import { EmergencyFundTransactionDto } from './dto/emergency-fund-transaction.dto';
import { SupabaseAuthGuard } from '../../common/guards/auth.guard';
import { CurrentUser, AuthenticatedUser } from '../../common/decorators/current-user.decorator';

@Controller('emergency-fund')
@UseGuards(SupabaseAuthGuard)
export class EmergencyFundController {
  constructor(private readonly emergencyFundService: EmergencyFundService) {}

  @Get()
  async getFund(@CurrentUser() user: AuthenticatedUser) {
    return this.emergencyFundService.getFund(user.id, user.token);
  }

  @Put()
  async upsertFund(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpsertEmergencyFundDto,
  ) {
    return this.emergencyFundService.upsertFund(user.id, dto, user.token);
  }

  @Post('contribute')
  @HttpCode(HttpStatus.OK)
  async contribute(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: EmergencyFundTransactionDto,
  ) {
    return this.emergencyFundService.contribute(user.id, dto, user.token);
  }

  @Post('withdraw')
  @HttpCode(HttpStatus.OK)
  async withdraw(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: EmergencyFundTransactionDto,
  ) {
    return this.emergencyFundService.withdraw(user.id, dto, user.token);
  }
}
