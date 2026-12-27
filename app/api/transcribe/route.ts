import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI, Type, Schema } from '@google/genai';

const ai = new GoogleGenAI();
const TARGET_LANGUAGES = ['English', 'Chinese', 'Thai', 'Vietnamese', 'Korean', 'Japanese'] as const;

const subtitleSchema: Schema = {
  type: Type.ARRAY,
  description: "รายการซับไตเติลภาษาลาวเรียงตามลำดับเวลา",
  items: {
    type: Type.OBJECT,
    properties: {
      startTime: {
        type: Type.STRING,
        description: "เวลาเริ่มต้นรูปแบบ MM:SS.ms เช่น 00:01.50",
      },
      endTime: {
        type: Type.STRING,
        description: "เวลาสิ้นสุดรูปแบบ MM:SS.ms เช่น 00:04.20",
      },
      text: {
        type: Type.STRING,
        description: "ข้อความคำพูดภาษาลาวที่ถอดเสียงได้ (สะกดให้ถูกต้องตามหลักภาษาลาว)",
      },
      translatedText: {
        type: Type.STRING,
        description: 'ຄຳແປເມື່ອເລືອກ targetLanguage; ຖ້າປິດການແປໃຫ້ເປັນຄ່າວ່າງ',
      },
    },
    required: ["startTime", "endTime", "text", "translatedText"],
  },
};

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get('file') as File;

    if (!file) {
      return NextResponse.json({ error: 'กรุณาแนบไฟล์เสียงหรือวิดีโอ' }, { status: 400 });
    }

    const requestedLanguage = formData.get('targetLanguage');
    if (requestedLanguage !== null && typeof requestedLanguage !== 'string') {
      return NextResponse.json({ error: 'ພາສາແປທີ່ເລືອກບໍ່ຖືກຕ້ອງ' }, { status: 400 });
    }
    const targetLanguage = typeof requestedLanguage === 'string'
      ? requestedLanguage.trim() || 'none'
      : 'none';
    if (targetLanguage !== 'none' && !TARGET_LANGUAGES.some((language) => language === targetLanguage)) {
      return NextResponse.json({ error: 'ພາສາແປທີ່ເລືອກບໍ່ຮອງຮັບ' }, { status: 400 });
    }

    const bytes = await file.arrayBuffer();
    const base64Data = Buffer.from(bytes).toString('base64');

    const transcriptionPrompt = `
      คุณคือผู้เชี่ยวชาญด้านการถอดเสียงและสร้างซับไตเติลภาษาลาวสำหรับคลิปวิดีโอสั้น (TikTok/Reels)
      จงฟังเสียงจากไฟล์นี้และถอดเสียงเป็นข้อความภาษาลาวให้ถูกต้องเป็นธรรมชาติ
      แบ่งประโยคเป็นท่อนสั้นๆ อ่านง่ายบนหน้าจอมือถือ และระบุเวลาเริ่ม-จบให้แม่นยำ
    `;
    const translationPrompt = targetLanguage === 'none'
      ? `
      ຖອດສຽງເປັນພາສາລາວຢ່າງດຽວ ຫ້າມແປເປັນພາສາໄທ ຫຼື ພາສາອື່ນເດັດຂາດ
      ແລະ ໃຫ້ຄ່າ translatedText ເປັນຄ່າວ່າງ (empty string) ໃນທຸກລາຍການ
      `
      : `
      สำหรับทุกรายการ ให้แปลความหมายของข้อความภาษาลาวใน text เป็นภาษา ${targetLanguage} อย่างเป็นธรรมชาติ
      ใส่คำแปลใน translatedText โดยรักษาความหมายและบริบทของประโยค ห้ามเว้น translatedText เมื่อมีข้อความภาษาลาว
      `;

    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents: [
        {
          inlineData: {
            data: base64Data,
            mimeType: file.type,
          },
        },
        `${transcriptionPrompt}\n${translationPrompt}`,
      ],
      config: {
        responseMimeType: 'application/json',
        responseSchema: subtitleSchema,
        temperature: 0.2,
      },
    });

    const parsedSubtitles = JSON.parse(response.text || '[]') as Array<Record<string, unknown>>;
    const subtitles = targetLanguage === 'none'
      ? parsedSubtitles.map((subtitle) => ({ ...subtitle, translatedText: '' }))
      : parsedSubtitles;

    return NextResponse.json({ subtitles });
  } catch (error) {
    console.error('Transcription error:', error);
    return NextResponse.json(
      { error: 'เกิดข้อผิดพลาดในการถอดเสียง กรุณาลองใหม่อีกครั้ง' },
      { status: 500 }
    );
  }
}