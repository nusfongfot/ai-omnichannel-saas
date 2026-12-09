import { ApiProperty } from '@nestjs/swagger';
import { IsIn } from 'class-validator';

export class UpgradePlanDto {
  @ApiProperty({
    description: 'แพ็กเกจที่ต้องการอัปเกรด',
    enum: ['STARTER', 'PRO'],
    example: 'PRO',
  })
  @IsIn(['STARTER', 'PRO'], {
    message: 'แพ็กเกจต้องเป็น STARTER หรือ PRO เท่านั้น',
  })
  planType: 'STARTER' | 'PRO';
}
