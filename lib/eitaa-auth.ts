import crypto from 'node:crypto';

export interface VerifiedEitaaUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  language_code?: string;
  photo_url?: string;
}

export interface InitDataVerificationResult {
  ok: boolean;
  mode: 'verified' | 'unconfigured' | 'invalid' | 'preview';
  reason?: string;
  authDate?: number;
  user?: VerifiedEitaaUser;
}

/**
 * Validates Eitaa Mini App `initData` on the server per Eitaa JsSDK docs:
 * "اعتبارسنجی داده‌ها حتماً باید در سرور انجام شود و نباید به initDataUnsafe در سمت کلاینت اعتماد کرد."
 */
export function validateEitaaInitData(
  initData: string,
  botToken: string | undefined,
  maxAgeSeconds: number = 86400,
  nowEpochSeconds: number = Math.floor(Date.now() / 1000)
): InitDataVerificationResult {
  if (!initData || !initData.trim()) {
    return { ok: false, mode: 'invalid', reason: 'رشته initData ارسال نشده است.' };
  }

  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash) {
    return { ok: false, mode: 'invalid', reason: 'فیلد hash در initData یافت نشد.' };
  }

  let parsedUser: VerifiedEitaaUser | undefined;
  const userRaw = params.get('user');
  if (userRaw) {
    try {
      parsedUser = JSON.parse(userRaw) as VerifiedEitaaUser;
    } catch {
      return { ok: false, mode: 'invalid', reason: 'فرمت اطلاعات کاربر نامعتبر است.' };
    }
  }

  const authDateRaw = params.get('auth_date');
  const authDate = authDateRaw ? Number(authDateRaw) : NaN;

  if (!botToken || !botToken.trim()) {
    return {
      ok: false,
      mode: 'unconfigured',
      reason: 'توکن ربات ایتا (EITAA_BOT_TOKEN) روی سرور تنظیم نشده است.',
      authDate: Number.isFinite(authDate) ? authDate : undefined,
      user: parsedUser,
    };
  }

  if (Number.isFinite(authDate) && maxAgeSeconds > 0) {
    if (nowEpochSeconds - authDate > maxAgeSeconds) {
      return { ok: false, mode: 'invalid', reason: 'نشست initData منقضی شده است.' };
    }
  }

  const pairs: string[] = [];
  params.forEach((value, key) => {
    if (key !== 'hash') {
      pairs.push(`${key}=${value}`);
    }
  });
  pairs.sort((a, b) => a.localeCompare(b));
  const dataCheckString = pairs.join('\n');

  const secretKey = crypto
    .createHmac('sha256', 'WebAppData')
    .update(botToken.trim())
    .digest();

  const computedHash = crypto
    .createHmac('sha256', secretKey)
    .update(dataCheckString)
    .digest('hex');

  const expectedBuf = Buffer.from(computedHash, 'hex');
  const receivedBuf = Buffer.from(hash, 'hex');

  if (
    expectedBuf.length !== receivedBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, receivedBuf)
  ) {
    return { ok: false, mode: 'invalid', reason: 'امضای دیجیتال initData نامعتبر است.' };
  }

  return {
    ok: true,
    mode: 'verified',
    authDate: Number.isFinite(authDate) ? authDate : undefined,
    user: parsedUser,
  };
}
