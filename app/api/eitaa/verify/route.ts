import { NextRequest, NextResponse } from 'next/server';
import { validateEitaaInitData } from '@/lib/eitaa-auth';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { initData?: string };
    const initData = typeof body?.initData === 'string' ? body.initData : '';

    if (!initData.trim()) {
      return NextResponse.json(
        {
          ok: false,
          mode: 'preview',
          reason: 'برنامک خارج از محیط ایتا (حالت پیش‌نمایش مرورگر) اجرا شده است.',
        },
        { status: 200 }
      );
    }

    const result = validateEitaaInitData(initData, process.env.EITAA_BOT_TOKEN);
    return NextResponse.json(result, { status: 200 });
  } catch {
    return NextResponse.json(
      { ok: false, mode: 'invalid', reason: 'خطا در پردازش درخواست اعتبارسنجی.' },
      { status: 400 }
    );
  }
}
