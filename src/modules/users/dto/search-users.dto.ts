import { IsNotEmpty, IsString, MinLength } from 'class-validator';

export class SearchUsersDto {
  @IsNotEmpty({ message: 'Search term is required' })
  @IsString()
  @MinLength(3, { message: 'Search query must be at least 3 characters' })
  q: string;
}
