import { IsOptional, IsString, Matches } from 'class-validator';

export class BudgetQueryDto {
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}$/, { message: 'Month filter must be in format YYYY-MM' })
  month?: string;
}
