import { IsNotEmpty, IsNumber, IsPositive, IsString, Matches } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateBudgetDto {
  @IsNotEmpty({ message: 'Category ID is required' })
  @IsString()
  categoryId: string;

  @IsNotEmpty({ message: 'Limit amount is required' })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive({ message: 'Budget limit must be positive' })
  limitAmount: number;

  @IsNotEmpty({ message: 'Month-Year is required' })
  @IsString()
  @Matches(/^\d{4}-\d{2}$/, { message: 'Month-Year must be in format YYYY-MM' })
  monthYear: string;
}
