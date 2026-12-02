import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class CreateWorkspaceDto {
  @ApiProperty({
    description: 'ชื่อร้านค้าหรือคลินิก',
    example: 'คลินิกความงาม ดร.สมชาย',
  })
  @IsString()
  @IsNotEmpty({ message: 'กรุณาระบุชื่อร้านค้าหรือคลินิก' })
  @MaxLength(100)
  name: string;

  @ApiPropertyOptional({
    description: 'ประเภทของธุรกิจ',
    enum: ['CLINIC', 'RETAIL', 'CAFE', 'OTHER'],
    example: 'CLINIC',
  })
  @IsOptional()
  @IsIn(['CLINIC', 'RETAIL', 'CAFE', 'OTHER'], {
    message: 'ประเภทธุรกิจต้องเป็น CLINIC, RETAIL, CAFE หรือ OTHER เท่านั้น',
  })
  businessType?: string;

  @ApiPropertyOptional({
    description: 'บุคลิกและน้ำเสียงของ AI เช่น การใช้คำลงท้าย',
    example: 'ตอบลูกค้าอย่างสุภาพ นุ่มนวล ใช้คำลงท้าย คะ/ขา เสมอ',
  })
  @IsOptional()
  @IsString()
  tonePrompt?: string;
}

export class UpdateWorkspaceSettingsDto extends CreateWorkspaceDto {
  @ApiPropertyOptional({
    description: 'กฎเหล็กหรือข้อห้ามที่ AI ห้ามตอบเด็ดขาด',
    example: '1. ห้ามวินิจฉัยโรคแทนแพทย์ 2. ห้ามรับปากเรื่องคืนเงิน',
  })
  @IsOptional()
  @IsString()
  guardrailRules?: string;
}
