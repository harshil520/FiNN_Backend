import { IsEnum, IsNotEmpty, IsNumber, IsOptional, IsPositive, IsString } from 'class-validator';
import { Type } from 'class-transformer';

export enum AssetType {
  CASH = 'Cash',
  BANK = 'Bank',
  SAVINGS = 'Savings',
  INVESTMENT = 'Investment',
  OTHER = 'Other',
}

export class CreateAssetDto {
  @IsNotEmpty({ message: 'Asset name is required' })
  @IsString()
  name: string;

  @IsNotEmpty({ message: 'Asset type is required' })
  @IsEnum(AssetType)
  type: AssetType;

  @IsNotEmpty({ message: 'Asset value is required' })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  value: number;

  @IsOptional()
  @IsString()
  source?: 'new' | 'existing' = 'existing';
}
