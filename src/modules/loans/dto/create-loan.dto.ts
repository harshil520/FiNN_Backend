import {
  IsEnum,
  IsISO8601,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';

export enum LoanDirection {
  BORROWED = 'Borrowed',
  LENT = 'Lent',
}

export enum LoanMode {
  AMORTIZED = 'AMORTIZED',
  INTEREST_ONLY = 'INTEREST_ONLY',
}

export enum InterestFrequency {
  MONTHLY = 'Monthly',
  YEARLY = 'Yearly',
}

export enum LoanStatus {
  ACTIVE = 'Active',
  OVERDUE = 'Overdue',
  CLOSED = 'Closed',
  INTEREST_PENDING = 'Interest Pending',
  SETTLED = 'Settled',
}

export enum PaymentType {
  INTEREST = 'INTEREST',
  PRINCIPAL = 'PRINCIPAL',
  AMORTIZATION = 'AMORTIZATION',
}

export class CreateLoanDto {
  @IsNotEmpty({ message: 'Person name is required' })
  @IsString()
  personName: string;

  @IsNotEmpty({ message: 'Direction is required' })
  @IsEnum(LoanDirection)
  direction: LoanDirection;

  @IsNotEmpty({ message: 'Loan mode is required' })
  @IsEnum(LoanMode)
  loanMode: LoanMode;

  @IsNotEmpty({ message: 'Principal amount is required' })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  principalAmount: number;

  @IsNotEmpty({ message: 'Interest rate is required' })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  interestRate: number;

  @IsNotEmpty({ message: 'Interest frequency is required' })
  @IsEnum(InterestFrequency)
  interestFrequency: InterestFrequency;

  @IsNotEmpty({ message: 'Start date is required' })
  @IsISO8601()
  startDate: string;

  @IsOptional()
  @IsISO8601()
  dueDate?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsEnum(LoanStatus)
  status?: LoanStatus = LoanStatus.ACTIVE;
}
