import {
  IsEnum,
  IsISO8601,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  InterestFrequency,
  LoanDirection,
  LoanMode,
  LoanStatus,
} from './create-loan.dto';

export class UpdateLoanDto {
  @IsOptional()
  @IsString()
  personName?: string;

  @IsOptional()
  @IsEnum(LoanDirection)
  direction?: LoanDirection;

  @IsOptional()
  @IsEnum(LoanMode)
  loanMode?: LoanMode;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  principalAmount?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  interestRate?: number;

  @IsOptional()
  @IsEnum(InterestFrequency)
  interestFrequency?: InterestFrequency;

  @IsOptional()
  @IsISO8601()
  startDate?: string;

  @IsOptional()
  @IsISO8601()
  dueDate?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsEnum(LoanStatus)
  status?: LoanStatus;
}
