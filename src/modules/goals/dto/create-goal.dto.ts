import { IsISO8601, IsNotEmpty, IsNumber, IsOptional, IsPositive, IsString, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateGoalDto {
  @IsNotEmpty({ message: 'Goal name is required' })
  @IsString()
  name: string;

  @IsNotEmpty({ message: 'Target amount is required' })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive({ message: 'Target amount must be positive' })
  targetAmount: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  currentAmount?: number = 0;

  @IsOptional()
  @IsISO8601()
  targetDate?: string;

  @IsOptional()
  @IsString()
  progressColor?: string = 'emerald';
}
