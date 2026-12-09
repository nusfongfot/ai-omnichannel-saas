export type PlanType = 'FREE_TRIAL' | 'STARTER' | 'PRO';

export interface PlanConfig {
  id: PlanType;
  name: string;
  priceThb: number;
  durationDays: number;
  maxWorkspaces: number;
  credits: number;
  allowAutoPilot: boolean;
  features: string[];
}

export const SUBSCRIPTION_PLANS: Record<PlanType, PlanConfig> = {
  FREE_TRIAL: {
    id: 'FREE_TRIAL',
    name: 'Free Trial (ทดลองใช้ 7 วัน)',
    priceThb: 0,
    durationDays: 7,
    maxWorkspaces: 1,
    credits: 50,
    allowAutoPilot: true,
    features: [
      'เชื่อมต่อ 1 ร้านค้า',
      'โควตา AI 50 เครดิต',
      'ทดลองใช้ AI Auto-Pilot ตอบอัตโนมัติ 24 ชม.',
      'อัปโหลดเอกสารความรู้ PDF (RAG)',
    ],
  },
  STARTER: {
    id: 'STARTER',
    name: 'Starter Plan',
    priceThb: 299,
    durationDays: 30,
    maxWorkspaces: 1,
    credits: 1000,
    allowAutoPilot: false,
    features: [
      'เชื่อมต่อ 1 ร้านค้า',
      'โควตา AI 1,000 เครดิต/เดือน',
      'โหมด AI Co-Pilot (ร่างคำตอบให้แอดมินกดส่ง)',
      'จัดการรีวิว + อัปโหลด PDF ไม่จำกัด',
    ],
  },
  PRO: {
    id: 'PRO',
    name: 'Pro Plan (ยอดนิยม)',
    priceThb: 699,
    durationDays: 30,
    maxWorkspaces: 3,
    credits: 5000,
    allowAutoPilot: true,
    features: [
      'เชื่อมต่อสูงสุด 3 ร้านค้า/สาขา',
      'โควตา AI 5,000 เครดิต/เดือน',
      'เปิดใช้ AI Auto-Pilot ตอบอัตโนมัติเต็มรูปแบบ',
      'เชื่อมต่อ LINE OA + Facebook + Instagram ครบทุกช่องทาง',
    ],
  },
};
