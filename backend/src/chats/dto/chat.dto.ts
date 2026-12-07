import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
} from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';

export class CreateChannelDto {
  @ApiProperty({
    description: 'แพลตฟอร์มแชท',
    enum: ['LINE', 'FACEBOOK', 'WEB_TEST'],
    example: 'WEB_TEST',
  })
  @IsIn(['LINE', 'FACEBOOK', 'WEB_TEST', 'INSTAGRAM'])
  platform: string;

  @ApiProperty({
    description: 'ชื่อช่องทางแชทที่แสดงในระบบ',
    example: 'LINE OA คลินิกสาขาสยาม',
  })
  @IsString()
  @IsNotEmpty({ message: 'กรุณาระบุชื่อช่องทางแชท' })
  channelName: string;

  @ApiProperty({
    description: 'รหัสอ้างอิงช่องทางภายนอก (เช่น LINE Channel ID หรือใส่ test-01)',
    example: 'line-channel-001',
  })
  @IsString()
  @IsNotEmpty()
  externalId: string;

  @ApiProperty({
    description: 'Channel Access Token (ถ้าเป็น WEB_TEST ใส่ dummy-token ได้)',
    example: 'dummy-access-token',
  })
  @IsString()
  @IsNotEmpty()
  accessToken: string;

  @ApiPropertyOptional({
    description: 'เปิดโหมดให้ AI ตอบอัตโนมัติ 24 ชม. ทันทีที่ลูกค้าทักมาหรือไม่',
    example: true,
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  isAutoReply?: boolean;

  @ApiPropertyOptional({
    description:
      'Channel Secret จาก LINE Developers (ใช้ตรวจสอบความปลอดภัย Webhook)',
    example: 'a1b2c3d4e5f6...',
  })
  @IsOptional()
  @IsString()
  webhookSecret?: string;
}

export class QueryConversationDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    description: 'กรองตามสถานะห้องแชท',
    enum: ['OPEN', 'CLOSED'],
  })
  @IsOptional()
  @IsIn(['OPEN', 'CLOSED'])
  status?: string;
}

export class SendAdminMessageDto {
  @ApiProperty({
    description: 'ข้อความที่แอดมินต้องการส่งหาลูกค้า',
    example: 'คุณลูกค้าสะดวกเข้ามาวันเสาร์เวลา 14:00 น. ไหมคะ เดี๋ยวแอดมินลงคิวให้ค่ะ',
  })
  @IsString()
  @IsNotEmpty({ message: 'กรุณาระบุข้อความตอบกลับ' })
  content: string;
}

export class ToggleAutoPilotDto {
  @ApiProperty({
    description: 'true = ให้ AI ตอบอัตโนมัติ, false = ให้แอดมินคนจริงดูแล',
    example: false,
  })
  @IsBoolean()
  isAutoPilot: boolean;
}

export class SimulateIncomingChatDto {
  @ApiProperty({
    description: 'ID ของ Channel ที่ต้องการจำลองแชท',
    example: 'ใส่_channelId_ที่ได้จาก_POST_/chats/channels',
  })
  @IsString()
  @IsNotEmpty()
  channelId: string;

  @ApiProperty({
    description: 'รหัสสมมติของลูกค้า (ใช้รหัสเดิมเพื่อคุยต่อเนื่องในห้องเดิม)',
    example: 'cust-somying-01',
  })
  @IsString()
  @IsNotEmpty()
  customerExternalId: string;

  @ApiPropertyOptional({
    description: 'ชื่อลูกค้า',
    example: 'คุณสมหญิง',
  })
  @IsOptional()
  @IsString()
  customerName?: string;

  @ApiProperty({
    description: 'ข้อความที่ลูกค้าพิมพ์ส่งเข้ามา',
    example: 'สวัสดีค่ะ สนใจทำ Pico Laser ค่ะ',
  })
  @IsString()
  @IsNotEmpty()
  text: string;
}
