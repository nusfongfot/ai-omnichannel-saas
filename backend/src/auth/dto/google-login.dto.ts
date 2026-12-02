import { IsNotEmpty, IsString } from 'class-validator';

export class GoogleLoginDto {
  @IsString({ message: 'Token ต้องเป็นข้อความเท่านั้น' })
  @IsNotEmpty({ message: 'กรุณาส่ง Google ID Token' })
  token: string;
}
