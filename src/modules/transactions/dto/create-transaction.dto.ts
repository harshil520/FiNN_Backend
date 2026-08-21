import {
  IsEnum,
  IsISO8601,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
} from 'class-validator';
import { Type } from 'class-transformer';

export enum TransactionType {
  INCOME = 'income',
  EXPENSE = 'expense',
}

export enum PaymentMode {
  CASH = 'Cash',
  CARD = 'Card',
  UPI = 'UPI',
  BANK_TRANSFER = 'Bank Transfer',
}

export enum TransactionStatus {
  PENDING = 'PENDING',
  PAID = 'PAID',
}

export class CreateTransactionDto {
  @IsNotEmpty({ message: 'Amount is required' })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive({ message: 'Amount must be positive' })
  amount: number;

  @IsNotEmpty({ message: 'Type is required' })
  @IsEnum(TransactionType, { message: 'Type must be "income" or "expense"' })
  type: TransactionType;

  @IsNotEmpty({ message: 'Category ID is required' })
  @IsString()
  categoryId: string;

  @IsNotEmpty({ message: 'Date is required' })
  @IsISO8601({}, { message: 'Date must be a valid ISO 8601 string' })
  date: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsNotEmpty({ message: 'Payment mode is required' })
  @IsEnum(PaymentMode, { message: 'Invalid payment mode' })
  paymentMode: PaymentMode;

  @IsOptional()
  @IsEnum(TransactionStatus)
  status?: TransactionStatus = TransactionStatus.PAID;

  @IsOptional()
  @IsUUID()
  loanId?: string;
}
