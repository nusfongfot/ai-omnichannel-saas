import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class GoogleLoginDto {
  @ApiProperty({
    description: 'Token ต้องเป็นข้อความเท่านั้น',
    example: 'Google ID Token',
  })
  @IsString({ message: 'Token ต้องเป็นข้อความเท่านั้น' })
  @IsNotEmpty({ message: 'กรุณาส่ง Google ID Token' })
  token: string;
}
