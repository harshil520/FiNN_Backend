import { IsEmail, IsNotEmpty, IsString, Length } from 'class-validator';

export class VerifyOtpDto {
  @IsNotEmpty({ message: 'Email is required' })
  @IsEmail({}, { message: 'Invalid email address format' })
  email: string;

  @IsNotEmpty({ message: 'OTP token is required' })
  @IsString()
  @Length(6, 6, { message: 'OTP must be exactly 6 digits' })
  token: string;
}
