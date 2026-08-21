import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { SupabaseService } from '../../infrastructure/supabase/supabase.service';
import { BalanceService } from '../balance/balance.service';
import { CreateLoanDto, LoanDirection } from './dto/create-loan.dto';
import { UpdateLoanDto } from './dto/update-loan.dto';
import { CreateLoanPaymentDto } from './dto/create-payment.dto';
import { LoanEngine, LoanInput } from './loan-engine';
import { ErrorCode } from '../../common/constants/error-codes';

@Injectable()
export class LoansService {
  private readonly logger = new Logger(LoansService.name);

  constructor(
    private readonly supabaseService: SupabaseService,
    private readonly balanceService: BalanceService,
  ) {}

  async listLoans(userId: string, token?: string) {
    const client = this.supabaseService.getClient(token);
    const { data, error } = await client
      .from('loans')
      .select('*, payments:loan_payments_raw(*)')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      this.logger.error(`Error listing loans for ${userId}: ${error.message}`);
      throw new InternalServerErrorException({
        code: ErrorCode.DATABASE_ERROR,
        message: 'Could not fetch loans',
      });
    }

    return (data || []).map((l) => {
      const loanInput = this.mapToLoanInput(l);
      return LoanEngine.calculateState(loanInput);
    });
  }

  async getLoanSummary(userId: string, token?: string) {
    const client = this.supabaseService.getClient(token);
    const { data, error } = await client
      .from('loans')
      .select('*, payments:loan_payments_raw(*)')
      .eq('user_id', userId);

    if (error) {
      throw new InternalServerErrorException({
        code: ErrorCode.DATABASE_ERROR,
        message: 'Could not fetch loans for summary',
      });
    }

    const loanInputs = (data || []).map((l) => this.mapToLoanInput(l));
    return LoanEngine.calculatePortfolioSummary(loanInputs);
  }

  async getLoan(userId: string, id: string, token?: string) {
    const client = this.supabaseService.getClient(token);
    const { data, error } = await client
      .from('loans')
      .select('*, payments:loan_payments_raw(*)')
      .eq('id', id)
      .single();

    if (error || !data) {
      throw new NotFoundException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Loan not found',
      });
    }

    if (data.user_id !== userId) {
      throw new ForbiddenException({
        code: ErrorCode.FORBIDDEN,
        message: 'Access denied to this loan',
      });
    }

    const loanInput = this.mapToLoanInput(data);
    return LoanEngine.calculateState(loanInput);
  }

  async createLoan(userId: string, dto: CreateLoanDto, token?: string) {
    const client = this.supabaseService.getClient(token);
    const { data, error } = await client
      .from('loans')
      .insert([
        {
          user_id: userId,
          person_name: dto.personName,
          direction: dto.direction,
          loan_mode: dto.loanMode,
          principal_amount: dto.principalAmount,
          interest_rate: dto.interestRate,
          interest_frequency: dto.interestFrequency,
          start_date: dto.startDate,
          due_date: dto.dueDate || null,
          notes: dto.notes || null,
          status: dto.status || 'Active',
        },
      ])
      .select('*, payments:loan_payments_raw(*)')
      .single();

    if (error || !data) {
      this.logger.error(`Error creating loan: ${error?.message}`);
      throw new InternalServerErrorException({
        code: ErrorCode.DATABASE_ERROR,
        message: error?.message || 'Could not create loan',
      });
    }

    // Atomic balance update on creation: Borrowed adds money, Lent takes money away
    const amountChange = dto.direction === LoanDirection.BORROWED ? dto.principalAmount : -dto.principalAmount;
    await this.balanceService.updateBalance(userId, amountChange, dto.startDate, token);

    const loanInput = this.mapToLoanInput(data);
    return LoanEngine.calculateState(loanInput);
  }

  async updateLoan(userId: string, id: string, dto: UpdateLoanDto, token?: string) {
    await this.getLoan(userId, id, token);
    const client = this.supabaseService.getClient(token);

    const updates: Record<string, any> = {};
    if (dto.personName !== undefined) updates.person_name = dto.personName;
    if (dto.direction !== undefined) updates.direction = dto.direction;
    if (dto.loanMode !== undefined) updates.loan_mode = dto.loanMode;
    if (dto.principalAmount !== undefined) updates.principal_amount = dto.principalAmount;
    if (dto.interestRate !== undefined) updates.interest_rate = dto.interestRate;
    if (dto.interestFrequency !== undefined) updates.interest_frequency = dto.interestFrequency;
    if (dto.startDate !== undefined) updates.start_date = dto.startDate;
    if (dto.dueDate !== undefined) updates.due_date = dto.dueDate;
    if (dto.notes !== undefined) updates.notes = dto.notes;
    if (dto.status !== undefined) updates.status = dto.status;

    const { data: updated, error } = await client
      .from('loans')
      .update(updates)
      .eq('id', id)
      .select('*, payments:loan_payments_raw(*)')
      .single();

    if (error || !updated) {
      throw new InternalServerErrorException({
        code: ErrorCode.DATABASE_ERROR,
        message: 'Could not update loan',
      });
    }

    const loanInput = this.mapToLoanInput(updated);
    return LoanEngine.calculateState(loanInput);
  }

  async deleteLoan(userId: string, id: string, token?: string) {
    const loan = await this.getLoan(userId, id, token);
    const client = this.supabaseService.getClient(token);

    // If there is outstanding principal, reverse it from the balance:
    // Borrowed loan delete removes cash (cancelling debt)
    // Lent loan delete returns cash to balance (cancelling outstanding asset)
    if (loan.principalOutstanding > 0.01) {
      const amountChange = loan.direction === LoanDirection.BORROWED
        ? -loan.principalOutstanding
        : loan.principalOutstanding;

      await this.balanceService.updateBalance(userId, amountChange, new Date(), token);
    }

    const { error } = await client
      .from('loans')
      .delete()
      .eq('id', id);

    if (error) {
      throw new InternalServerErrorException({
        code: ErrorCode.DATABASE_ERROR,
        message: 'Failed to delete loan',
      });
    }

    return {
      message: 'Loan deleted successfully',
      adjustedBalance: loan.principalOutstanding,
    };
  }

  async recordPayment(userId: string, loanId: string, dto: CreateLoanPaymentDto, token?: string) {
    const loan = await this.getLoan(userId, loanId, token);
    const client = this.supabaseService.getClient(token);
    const date = dto.date || new Date().toISOString();

    // 1. Insert payment into database
    const { data: payment, error: paymentError } = await client
      .from('loan_payments_raw')
      .insert([
        {
          loan_id: loanId,
          user_id: userId,
          amount: dto.amount,
          type: dto.type,
          date,
          notes: dto.notes || null,
        },
      ])
      .select()
      .single();

    if (paymentError || !payment) {
      this.logger.error(`Error recording loan payment: ${paymentError?.message}`);
      throw new InternalServerErrorException({
        code: ErrorCode.DATABASE_ERROR,
        message: paymentError?.message || 'Could not record loan payment',
      });
    }

    // 2. Adjust available balance based on direction:
    // If we Borrowed: making a payment reduces our available balance (-dto.amount)
    // If we Lent: receiving a payment increases our available balance (+dto.amount)
    const amountChange = loan.direction === LoanDirection.BORROWED ? -dto.amount : dto.amount;
    await this.balanceService.updateBalance(userId, amountChange, date, token);

    // 3. Return refreshed loan state
    return this.getLoan(userId, loanId, token);
  }

  private mapToLoanInput(raw: any): LoanInput {
    return {
      id: raw.id,
      personName: raw.person_name,
      direction: raw.direction,
      loanMode: raw.loan_mode,
      principalAmount: Number(raw.principal_amount),
      interestRate: Number(raw.interest_rate),
      interestFrequency: raw.interest_frequency,
      startDate: raw.start_date,
      dueDate: raw.due_date,
      notes: raw.notes,
      status: raw.status,
      payments: (raw.payments || []).map((p: any) => ({
        id: p.id,
        amount: Number(p.amount),
        date: p.date,
        type: p.type,
        notes: p.notes,
      })),
    };
  }
}
