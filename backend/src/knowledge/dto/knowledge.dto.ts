import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class CreateTextKnowledgeDto {
  @ApiProperty({
    description: 'หัวข้อเอกสารหรือหมวดหมู่ความรู้',
    example: 'โปรโมชั่นประจำเดือนและเวลาเปิด-ปิดคลินิก',
  })
  @IsString()
  @IsNotEmpty({ message: 'กรุณาระบุหัวข้อเอกสาร' })
  @MaxLength(150)
  title: string;

  @ApiProperty({
    description: 'เนื้อหาข้อมูลร้านค้าที่ต้องการสอนให้ AI จดจำ',
    example:
      'คลินิกเปิดให้บริการทุกวัน 10:00 - 20:00 น. ตั้งอยู่ที่สยามสแควร์ซอย 3 โปรโมชั่นเลเซอร์หน้าใส Pico Laser ครั้งละ 2,900 บาท จากปกติ 5,500 บาท',
  })
  @IsString()
  @IsNotEmpty({ message: 'กรุณาระบุเนื้อหาข้อมูล' })
  content: string;
}

export class UploadPdfKnowledgeDto {
  @ApiProperty({
    description: 'หัวข้อเอกสาร (ถ้าไม่กรอกจะใช้ชื่อไฟล์ PDF แทน)',
    example: 'คู่มือราคาบริการและแพ็กเกจทั้งหมด',
    required: false,
  })
  title?: string;

  @ApiProperty({
    type: 'string',
    format: 'binary',
    description: 'ไฟล์เอกสาร PDF (รองรับภาษาไทยและอังกฤษ)',
  })
  file: any;
}

export class AskKnowledgeDto {
  @ApiProperty({
    description: 'คำถามที่ต้องการทดสอบถาม AI',
    example: 'คลินิกเปิดกี่โมงคะ แล้วทำ Pico Laser ราคาเท่าไหร่?',
  })
  @IsString()
  @IsNotEmpty({ message: 'กรุณาระบุคำถาม' })
  question: string;
}
