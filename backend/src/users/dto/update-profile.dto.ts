import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

export class UpdateProfileDto {
  @ApiProperty({
    description: 'ชื่อแสดงผลของผู้ใช้งานหรือแอดมิน',
    example: 'แอดมินแพรว',
    minLength: 2,
    maxLength: 50,
  })
  @IsString({ message: 'ชื่อต้องเป็นข้อความเท่านั้น' })
  @IsNotEmpty({ message: 'กรุณาระบุชื่อแสดงผล' })
  @MinLength(2, { message: 'ชื่อต้องมีความยาวอย่างน้อย 2 ตัวอักษร' })
  @MaxLength(50, { message: 'ชื่อต้องมีความยาวไม่เกิน 50 ตัวอักษร' })
  name: string;
}
