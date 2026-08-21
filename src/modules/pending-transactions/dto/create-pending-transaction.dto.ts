import {
  IsArray,
  IsEnum,
  IsISO8601,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { PaymentMode, TransactionType } from '../../transactions/dto/create-transaction.dto';

export enum PendingTransactionStatus {
  PENDING = 'PENDING',
  PAID = 'PAID',
  PARTIAL_PAID = 'PARTIAL_PAID',
}

export class PendingItemDto {
  @IsNotEmpty({ message: 'Amount is required' })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  amount: number;

  @IsNotEmpty({ message: 'Type is required' })
  @IsEnum(TransactionType)
  type: TransactionType;

  @IsNotEmpty({ message: 'Person name is required' })
  @IsString()
  personName: string;

  @IsNotEmpty({ message: 'Date is required' })
  @IsISO8601()
  date: string;

  @IsOptional()
  @IsEnum(PaymentMode)
  paymentMode?: PaymentMode = PaymentMode.UPI;

  @IsOptional()
  @IsEnum(PendingTransactionStatus)
  status?: PendingTransactionStatus = PendingTransactionStatus.PENDING;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsUUID()
  recipientUserId?: string;

  @IsOptional()
  @IsUUID()
  splitGroupId?: string;

  @IsOptional()
  @IsUUID()
  parentId?: string;

  @IsOptional()
  @IsString()
  idempotencyKey?: string;
}

export class CreatePendingTransactionsDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PendingItemDto)
  transactions: PendingItemDto[];
}
