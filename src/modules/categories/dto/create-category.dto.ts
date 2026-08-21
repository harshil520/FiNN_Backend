import { IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export enum TransactionType {
  INCOME = 'income',
  EXPENSE = 'expense',
}

export class CreateCategoryDto {
  @IsNotEmpty({ message: 'Category name is required' })
  @IsString()
  name: string;

  @IsNotEmpty({ message: 'Icon identifier is required' })
  @IsString()
  icon: string;

  @IsNotEmpty({ message: 'Color code or class is required' })
  @IsString()
  color: string;

  @IsNotEmpty({ message: 'Type is required' })
  @IsEnum(TransactionType, { message: 'Type must be either "income" or "expense"' })
  type: TransactionType;

  @IsOptional()
  @IsString()
  subCategories?: string;
}
