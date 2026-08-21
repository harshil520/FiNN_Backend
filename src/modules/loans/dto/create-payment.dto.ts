import {
  IsEnum,
  IsISO8601,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
} from 'class-validator';
import { Type } from 'class-transformer';
import { PaymentType } from './create-loan.dto';

export class CreateLoanPaymentDto {
  @IsNotEmpty({ message: 'Amount is required' })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive({ message: 'Payment amount must be greater than zero' })
  amount: number;

  @IsNotEmpty({ message: 'Payment type is required' })
  @IsEnum(PaymentType, { message: 'Type must be INTEREST, PRINCIPAL, or AMORTIZATION' })
  type: PaymentType;

  @IsOptional()
  @IsISO8601()
  date?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}
