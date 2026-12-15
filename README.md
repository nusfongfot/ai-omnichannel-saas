# 🚀 AI Omnichannel & Review Management SaaS (Backend)

ระบบหลังบ้านสำหรับแพลตฟอร์มจัดการแชทลูกค้าและรีวิวอัจฉริยะแบบ Multi-tenant SaaS ที่ขับเคลื่อนด้วย **Google Gemini AI** และ **RAG (Retrieval-Augmented Generation)** 
รองรับการทำงานทั้งแบบ **AI Co-Pilot** (ผู้ช่วยแอดมิน) และ **AI Auto-Pilot** (ตอบอัตโนมัติ 24 ชม.)

---

## ✨ Key Features

- **Core Architecture:**
  - Global Error Handling (`AllExceptionsFilter`) & Standardized Response Transform
  - Strict DTO Validation (`class-validator`) & Interactive API Docs (**Swagger UI**)
  - Multi-tenant Architecture แยกข้อมูลร้านค้าด้วย Header Context (`x-workspace-id`)
  - Generic `BaseRepository` รองรับ Pagination, Sorting และ Search ในตัว
- **Authentication & Multi-tenant Workspaces:**
  - เข้าสู่ระบบด้วย **Google OAuth 2.0** และยืนยันตัวตนผ่าน **JWT Strategy**
  - ระบบจัดการร้านค้า/สาขา พร้อม **Role & Workspace Guards** ป้องกันการเข้าถึงข้อมูลข้ามร้าน
- **AI Review Manager:**
  - วิเคราะห์อารมณ์ลูกค้า (Sentiment Analysis) และสกัดคีย์เวิร์ดสำคัญ (Auto-Tagging)
  - ร่างคำตอบกลับรีวิวอัตโนมัติ 3 สไตล์ (ทางการ, เป็นกันเอง, แก้ไขสถานการณ์) ด้วย **Gemini AI**
- **AI Knowledge Base (RAG Engine):**
  - รองรับการอัปโหลดเอกสารความรู้ของร้านค้า (`.pdf`) และข้อมูล FAQ
  - ระบบหั่นข้อความ (Text Chunking) และแปลงเป็น Vector 1,536 มิติด้วย **Gemini Embedding** ลงฐานข้อมูล **PostgreSQL (`pgvector`)**
  - ค้นหาข้อมูลอ้างอิงด้วย Cosine Similarity เพื่อให้ AI ตอบคำถามลูกค้าได้แม่นยำตามข้อมูลจริงของร้าน
- **Omnichannel Inbox & Real-time Webhooks:**
  - เชื่อมต่อรับ-ส่งข้อความจริงจาก **LINE Official Account**, **Facebook Messenger** และ **Instagram Direct**
  - จดจำบริบทการสนทนาต่อเนื่อง (Conversation History)
  - สลับโหมดการทำงานได้ทั้ง **AI Auto-Pilot** และ **AI Co-Pilot** พร้อมระบบดึงมือกลับให้แอดมินดูแลเอง (Human Handover)
  - แจ้งเตือนข้อความใหม่และสถานะการอ่าน (`unreadCount`) แบบเรียลไทม์ผ่าน **Socket.IO (WebSockets)**
- **Billing & Credit Quota System:**
  - ระบบแพ็กเกจสมาชิก (`Free Trial`, `Starter`, `Pro`)
  - ตรวจสอบสิทธิ์โควตาจำนวนร้านค้า ฟีเจอร์ Auto-Pilot และตัดเครดิตแบบ Atomic ทุกครั้งที่มีการใช้งาน AI

---

## 🛠️ Tech Stack

- **Framework:** NestJS (TypeScript)
- **Database & Vector Search:** PostgreSQL + `pgvector` (Supabase)
- **ORM:** Prisma v6
- **AI & Embeddings:** Google GenAI SDK (`gemini-3.5-flash-lite` & `gemini-embedding-001`)
- **Real-time:** Socket.IO (`@nestjs/websockets`)
- **External Integrations:** LINE Messaging API SDK, Meta Graph API (Facebook / Instagram)

---

## ⚙️ Quick Start (Local Development)

### 1. ติดตั้ง Dependencies
```bash
npm install
```

### 2. ตั้งค่า Environment Variables
สร้างไฟล์ `.env` ในโฟลเดอร์ `backend` และระบุค่าต่างๆ ดังนี้:
```env
PORT=5000
DATABASE_URL="postgresql://..."
FRONTEND_BASE_URL=""

JWT_SECRET="your-jwt-secret"

GOOGLE_CLIENT_ID="your-google-client-id"
GOOGLE_CLIENT_SECRET="your-google-client-secret"
GEMINI_API_KEY="your-gemini-api-key"
```
สร้างไฟล์ `.env` ในโฟลเดอร์ `frontend` และระบุค่าต่างๆ ดังนี้:
```env
กำลังพัฒนา
```

### 3. เตรียมฐานข้อมูลและรันเซิร์ฟเวอร์
```bash
# อัปเดต Schema ลงฐานข้อมูลและสร้าง Prisma Client
npx prisma@6 db push
npx prisma@6 generate

# รันเซิร์ฟเวอร์โหมดพัฒนา
npm run start:dev
```

### 4. ทดสอบ API ผ่าน Swagger UI
เปิดเบราว์เซอร์ไปที่: `https://ai-omnichannel-saas.onrender.com/api/v1/docs` (ต้องรอ service ตื่น ประมาณ 1 นาที)
