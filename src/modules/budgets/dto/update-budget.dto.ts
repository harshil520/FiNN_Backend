import { IsNotEmpty, IsNumber, IsPositive } from 'class-validator';
import { Type } from 'class-transformer';

export class UpdateBudgetDto {
  @IsNotEmpty({ message: 'Limit amount is required' })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive({ message: 'Budget limit must be positive' })
  limitAmount: number;
}
