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
import { LoansService } from './loans.service';
import { CreateLoanDto } from './dto/create-loan.dto';
import { UpdateLoanDto } from './dto/update-loan.dto';
import { CreateLoanPaymentDto } from './dto/create-payment.dto';
import { SupabaseAuthGuard } from '../../common/guards/auth.guard';
import { CurrentUser, AuthenticatedUser } from '../../common/decorators/current-user.decorator';

@Controller('loans')
@UseGuards(SupabaseAuthGuard)
export class LoansController {
  constructor(private readonly loansService: LoansService) {}

  @Get('summary')
  async getLoanSummary(@CurrentUser() user: AuthenticatedUser) {
    return this.loansService.getLoanSummary(user.id, user.token);
  }

  @Get()
  async listLoans(@CurrentUser() user: AuthenticatedUser) {
    return this.loansService.listLoans(user.id, user.token);
  }

  @Get(':id')
  async getLoan(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.loansService.getLoan(user.id, id, user.token);
  }

  @Get(':id/schedule')
  async getSchedule(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    const loan = await this.loansService.getLoan(user.id, id, user.token);
    return loan.schedule;
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async createLoan(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateLoanDto,
  ) {
    return this.loansService.createLoan(user.id, dto, user.token);
  }

  @Patch(':id')
  async updateLoan(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateLoanDto,
  ) {
    return this.loansService.updateLoan(user.id, id, dto, user.token);
  }

  @Delete(':id')
  async deleteLoan(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.loansService.deleteLoan(user.id, id, user.token);
  }

  @Post(':id/payments')
  @HttpCode(HttpStatus.CREATED)
  async recordPayment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: CreateLoanPaymentDto,
  ) {
    return this.loansService.recordPayment(user.id, id, dto, user.token);
  }
}
