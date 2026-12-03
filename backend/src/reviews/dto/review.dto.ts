import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';

export class CreateReviewDto {
  @ApiProperty({
    description: 'แหล่งที่มาของรีวิว',
    enum: ['GOOGLE_MAPS', 'WONGNAI', 'SHOPEE', 'FACEBOOK', 'OTHER'],
    example: 'GOOGLE_MAPS',
  })
  @IsIn(['GOOGLE_MAPS', 'WONGNAI', 'SHOPEE', 'FACEBOOK', 'OTHER'], {
    message: 'แหล่งที่มาของรีวิวไม่ถูกต้อง',
  })
  source: string;

  @ApiPropertyOptional({
    description: 'ชื่อลูกค้าผู้รีวิว',
    example: 'คุณสมหญิง ใจดี',
  })
  @IsOptional()
  @IsString()
  customerName?: string;

  @ApiProperty({
    description: 'คะแนนดาว (1 ถึง 5)',
    example: 2,
    minimum: 1,
    maximum: 5,
  })
  @IsInt({ message: 'คะแนนดาวต้องเป็นตัวเลขจำนวนเต็ม' })
  @Min(1, { message: 'คะแนนดาวต่ำสุดคือ 1' })
  @Max(5, { message: 'คะแนนดาวสูงสุดคือ 5' })
  rating: number;

  @ApiProperty({
    description: 'ข้อความรีวิวจากลูกค้า',
    example: 'คุณหมอมือเบามากค่ะ แต่รอคิวนานไปหน่อยเกือบชั่วโมงเลย',
  })
  @IsString()
  @IsNotEmpty({ message: 'กรุณาระบุข้อความรีวิว' })
  content: string;
}

export class QueryReviewDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    description: 'กรองตามสถานะการตอบกลับ',
    enum: ['PENDING', 'REPLIED'],
  })
  @IsOptional()
  @IsIn(['PENDING', 'REPLIED'])
  status?: string;

  @ApiPropertyOptional({
    description: 'กรองตามอารมณ์ที่ AI วิเคราะห์',
    enum: ['POSITIVE', 'NEUTRAL', 'NEGATIVE'],
  })
  @IsOptional()
  @IsIn(['POSITIVE', 'NEUTRAL', 'NEGATIVE'])
  sentiment?: string;
}

// 3. DTO สำหรับแอดมินกดยืนยันส่งคำตอบรีวิว
export class ReplyReviewDto {
  @ApiProperty({
    description: 'ข้อความคำตอบสุดท้ายที่แอดมินเลือกหรือแก้ไขเพื่อตอบกลับลูกค้า',
    example:
      'ขอบพระคุณคุณสมหญิงสำหรับคำชมเรื่องคุณหมอนะคะ ทางคลินิกต้องขออภัยในความล่าช้าเรื่องคิวด้วยค่ะ และจะนำไปปรับปรุงให้ดียิ่งขึ้นนะคะ',
  })
  @IsString()
  @IsNotEmpty({ message: 'กรุณาระบุข้อความตอบกลับ' })
  finalReply: string;
}
