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
import { PaymentMode } from '../../transactions/dto/create-transaction.dto';

export enum SubscriptionFrequency {
  MONTHLY = 'Monthly',
  YEARLY = 'Yearly',
}

export class CreateSubscriptionDto {
  @IsNotEmpty({ message: 'Subscription name is required' })
  @IsString()
  name: string;

  @IsNotEmpty({ message: 'Amount is required' })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  amount: number;

  @IsNotEmpty({ message: 'Frequency is required' })
  @IsEnum(SubscriptionFrequency)
  frequency: SubscriptionFrequency;

  @IsNotEmpty({ message: 'Next due date is required' })
  @IsISO8601()
  nextDueDate: string;

  @IsOptional()
  @IsISO8601()
  startDate?: string;

  @IsOptional()
  @IsString()
  categoryId?: string;

  @IsOptional()
  @IsEnum(PaymentMode)
  paymentMode?: PaymentMode;
}
