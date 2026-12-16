export type ChannelOwnership = 'own' | 'partner';

export type ChannelCategory =
  | 'فناوری'
  | 'خبری'
  | 'آموزشی'
  | 'سبک زندگی'
  | 'فروشگاهی'
  | 'مذهبی'
  | 'سرگرمی'
  | 'سایر';

export interface Channel {
  id: string;
  title: string;
  username: string; // normalized @handle
  ownership: ChannelOwnership;
  category: ChannelCategory;
  members: number;
  avgViews24h: number;
  adminUsername?: string;
  trustScore: 1 | 2 | 3 | 4 | 5;
  notes?: string;
  createdAt: string;
}

export type BookingKind = 'paid_ad' | 'exchange';
export type ExchangeMode = 'dual' | 'night' | 'list' | 'hourly';
export type BookingStatus = 'scheduled' | 'live' | 'completed' | 'cancelled';
export type PaymentStatus = 'unpaid' | 'deposit' | 'paid' | 'barter';

export interface Booking {
  id: string;
  kind: BookingKind;
  exchangeMode?: ExchangeMode;
  ownChannelId: string;
  partnerChannelId?: string;
  partnerTitle: string;
  partnerUsername: string;
  partnerAdminUsername?: string;
  bannerTitle: string;
  postLink?: string;
  startAt: string; // ISO string
  durationHours: number;
  status: BookingStatus;
  priceToman: number;
  paymentStatus: PaymentStatus;
  targetViews?: number;
  actualViews?: number;
  notes?: string;
  createdAt: string;
}

export interface DashboardMetrics {
  totalRevenueToman: number;
  pendingPaymentToman: number;
  liveCount: number;
  dueRemovalCount: number;
  scheduledCount: number;
  completedExchangeCount: number;
  completedAdCount: number;
  ownChannelsCount: number;
  partnerChannelsCount: number;
}

export const CHANNEL_CATEGORIES: ChannelCategory[] = [
  'فناوری',
  'خبری',
  'آموزشی',
  'سبک زندگی',
  'فروشگاهی',
  'مذهبی',
  'سرگرمی',
  'سایر',
];

export const EXCHANGE_MODE_LABELS: Record<ExchangeMode, string> = {
  dual: 'تبادل دوتایی',
  night: 'تبادل شبانه',
  list: 'تبادل لیستی',
  hourly: 'تبادل ساعتی',
};

export const BOOKING_STATUS_LABELS: Record<BookingStatus, string> = {
  scheduled: 'رزرو شده',
  live: 'منتشر شده',
  completed: 'تکمیل شده',
  cancelled: 'لغو شده',
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  unpaid: 'پرداخت نشده',
  deposit: 'بیعانه',
  paid: 'تسویه کامل',
  barter: 'تبادل (رایگان)',
};

export function normalizeUsername(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const withoutUrl = trimmed
    .replace(/^https?:\/\/(www\.)?eitaa\.com\//i, '')
    .replace(/^eitaa\.com\//i, '')
    .split(/[/?#]/)[0]
    .replace(/^@+/, '')
    .trim();
  if (!withoutUrl) return '';
  return `@${withoutUrl}`;
}

export function buildEitaaUrl(usernameOrUrl: string): string {
  const trimmed = usernameOrUrl.trim();
  if (!trimmed) return 'https://eitaa.com';
  if (/^https?:\/\/(www\.)?eitaa\.com\//i.test(trimmed)) {
    return trimmed;
  }
  const clean = normalizeUsername(trimmed).replace(/^@/, '');
  return clean ? `https://eitaa.com/${clean}` : 'https://eitaa.com';
}

export function computeEndAt(startAtIso: string, durationHours: number): Date {
  const startMs = new Date(startAtIso).getTime();
  const safeDuration = Number.isFinite(durationHours) && durationHours > 0 ? durationHours : 1;
  return new Date(startMs + safeDuration * 60 * 60 * 1000);
}

export function isDueForRemoval(booking: Booking, nowMs: number = Date.now()): boolean {
  if (booking.status !== 'live') return false;
  const endMs = computeEndAt(booking.startAt, booking.durationHours).getTime();
  if (Number.isNaN(endMs)) return false;
  return nowMs >= endMs;
}

export function isEndingSoon(
  booking: Booking,
  nowMs: number = Date.now(),
  windowMinutes: number = 30
): boolean {
  if (booking.status !== 'live') return false;
  const endMs = computeEndAt(booking.startAt, booking.durationHours).getTime();
  if (Number.isNaN(endMs)) return false;
  const diff = endMs - nowMs;
  return diff > 0 && diff <= windowMinutes * 60 * 1000;
}

export function findBookingConflicts(
  bookings: Booking[],
  candidate: {
    id?: string;
    ownChannelId: string;
    startAt: string;
    durationHours: number;
  }
): Booking[] {
  const candStart = new Date(candidate.startAt).getTime();
  if (Number.isNaN(candStart) || !candidate.ownChannelId) return [];
  const candEnd = computeEndAt(candidate.startAt, candidate.durationHours).getTime();

  return bookings.filter((b) => {
    if (b.id === candidate.id) return false;
    if (b.status === 'cancelled') return false;
    if (b.ownChannelId !== candidate.ownChannelId) return false;

    const bStart = new Date(b.startAt).getTime();
    if (Number.isNaN(bStart)) return false;
    const bEnd = computeEndAt(b.startAt, b.durationHours).getTime();

    return candStart < bEnd && candEnd > bStart;
  });
}

export function computeEngagementRate(avgViews24h: number, members: number): number {
  if (!Number.isFinite(members) || members <= 0 || !Number.isFinite(avgViews24h) || avgViews24h < 0) {
    return 0;
  }
  return Math.round((avgViews24h / members) * 1000) / 10;
}

export function computeDashboardMetrics(
  bookings: Booking[],
  channels: Channel[],
  nowMs: number = Date.now()
): DashboardMetrics {
  let totalRevenueToman = 0;
  let pendingPaymentToman = 0;
  let liveCount = 0;
  let dueRemovalCount = 0;
  let scheduledCount = 0;
  let completedExchangeCount = 0;
  let completedAdCount = 0;

  for (const b of bookings) {
    if (b.status === 'cancelled') continue;

    if (b.kind === 'paid_ad') {
      if (b.paymentStatus === 'paid') {
        totalRevenueToman += b.priceToman;
      } else if (b.paymentStatus === 'unpaid' || b.paymentStatus === 'deposit') {
        pendingPaymentToman += b.priceToman;
      }
    }

    if (b.status === 'live') {
      liveCount += 1;
      if (isDueForRemoval(b, nowMs)) {
        dueRemovalCount += 1;
      }
    } else if (b.status === 'scheduled') {
      scheduledCount += 1;
    } else if (b.status === 'completed') {
      if (b.kind === 'exchange') completedExchangeCount += 1;
      else completedAdCount += 1;
    }
  }

  return {
    totalRevenueToman,
    pendingPaymentToman,
    liveCount,
    dueRemovalCount,
    scheduledCount,
    completedExchangeCount,
    completedAdCount,
    ownChannelsCount: channels.filter((c) => c.ownership === 'own').length,
    partnerChannelsCount: channels.filter((c) => c.ownership === 'partner').length,
  };
}

export function formatPersianNumber(n: number): string {
  if (!Number.isFinite(n)) return '۰';
  return new Intl.NumberFormat('fa-IR').format(n);
}

export function formatToman(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return 'رایگان';
  return `${new Intl.NumberFormat('fa-IR').format(amount)} تومان`;
}

export function formatPersianDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'نامشخص';
  try {
    return new Intl.DateTimeFormat('fa-IR', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(d);
  } catch {
    return d.toLocaleString('fa-IR');
  }
}

export function formatRemainingTime(booking: Booking, nowMs: number = Date.now()): string {
  const endMs = computeEndAt(booking.startAt, booking.durationHours).getTime();
  if (Number.isNaN(endMs)) return '';
  const diffMs = endMs - nowMs;
  if (diffMs <= 0) {
    const overMin = Math.round(Math.abs(diffMs) / 60000);
    if (overMin < 60) return `${formatPersianNumber(overMin)} دقیقه گذشته از زمان حذف`;
    const overHrs = Math.round(overMin / 60);
    return `${formatPersianNumber(overHrs)} ساعت گذشته از زمان حذف`;
  }
  const remMin = Math.round(diffMs / 60000);
  if (remMin < 60) return `${formatPersianNumber(remMin)} دقیقه تا حذف`;
  const hrs = Math.floor(remMin / 60);
  const mins = remMin % 60;
  return mins > 0
    ? `${formatPersianNumber(hrs)} ساعت و ${formatPersianNumber(mins)} دقیقه تا حذف`
    : `${formatPersianNumber(hrs)} ساعت تا حذف`;
}

export function generateExchangeListText(params: {
  headerTitle: string;
  footerText: string;
  ownChannel?: Channel;
  partners: Channel[];
  timeWindowLabel: string;
}): string {
  const lines: string[] = [];
  const header = params.headerTitle.trim() || 'گلچین برترین کانال‌های ایتا';
  lines.push(`📌 ${header}`);
  if (params.timeWindowLabel.trim()) {
    lines.push(`⏰ زمان تبادل: ${params.timeWindowLabel.trim()}`);
  }
  lines.push('');

  const allItems: Channel[] = [];
  if (params.ownChannel) allItems.push(params.ownChannel);
  for (const p of params.partners) {
    if (!allItems.some((x) => x.id === p.id)) {
      allItems.push(p);
    }
  }

  allItems.forEach((ch, idx) => {
    const handle = normalizeUsername(ch.username);
    lines.push(`${formatPersianNumber(idx + 1)}. ${ch.title} (${ch.category})`);
    lines.push(`🔗 ${handle}`);
  });

  if (params.footerText.trim()) {
    lines.push('');
    lines.push(params.footerText.trim());
  }

  return lines.join('\n');
}

export function generateBookingReceiptText(booking: Booking, ownChannel?: Channel): string {
  const lines: string[] = [];
  const kindLabel =
    booking.kind === 'paid_ad'
      ? 'تاییدیه نوبت تبلیغ'
      : `هماهنگی ${booking.exchangeMode ? EXCHANGE_MODE_LABELS[booking.exchangeMode] : 'تبادل'}`;

  lines.push(`📋 ${kindLabel}`);
  if (ownChannel) {
    lines.push(`📣 کانال میزبان: ${ownChannel.title} (${normalizeUsername(ownChannel.username)})`);
  }
  lines.push(`🤝 کانال مقابل: ${booking.partnerTitle} (${normalizeUsername(booking.partnerUsername)})`);
  lines.push(`📝 عنوان بنر: ${booking.bannerTitle}`);
  lines.push(`🕒 زمان انتشار: ${formatPersianDateTime(booking.startAt)}`);
  lines.push(`⏳ مدت ماندگاری: ${formatPersianNumber(booking.durationHours)} ساعت`);
  const endAt = computeEndAt(booking.startAt, booking.durationHours);
  lines.push(`🧹 زمان حذف: ${formatPersianDateTime(endAt.toISOString())}`);
  if (booking.kind === 'paid_ad') {
    lines.push(`💳 تعرفه: ${formatToman(booking.priceToman)} (${PAYMENT_STATUS_LABELS[booking.paymentStatus]})`);
  }
  if (booking.postLink) {
    lines.push(`🔗 لینک بنر: ${booking.postLink}`);
  }
  return lines.join('\n');
}

export interface ValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}

export function validateChannelInput(input: {
  title: string;
  username: string;
  members: number;
  avgViews24h: number;
}): ValidationResult {
  const errors: Record<string, string> = {};
  if (!input.title.trim()) {
    errors.title = 'نام کانال را وارد کنید.';
  }
  const normalized = normalizeUsername(input.username);
  if (!normalized || normalized.length < 4) {
    errors.username = 'آیدی معتبر کانال (حداقل ۳ کاراکتر پس از @) را وارد کنید.';
  }
  if (!Number.isFinite(input.members) || input.members < 0) {
    errors.members = 'تعداد اعضا نمی‌تواند منفی باشد.';
  }
  if (!Number.isFinite(input.avgViews24h) || input.avgViews24h < 0) {
    errors.avgViews24h = 'میانگین بازدید نمی‌تواند منفی باشد.';
  }
  return { valid: Object.keys(errors).length === 0, errors };
}

export function validateBookingInput(input: {
  kind: BookingKind;
  ownChannelId: string;
  partnerTitle: string;
  partnerUsername: string;
  bannerTitle: string;
  startAt: string;
  durationHours: number;
  priceToman: number;
}): ValidationResult {
  const errors: Record<string, string> = {};
  if (!input.ownChannelId.trim()) {
    errors.ownChannelId = 'کانال میزبان (خودتان) را انتخاب کنید.';
  }
  if (!input.partnerTitle.trim()) {
    errors.partnerTitle = 'نام کانال مقابل یا سفارش‌دهنده را وارد کنید.';
  }
  if (!normalizeUsername(input.partnerUsername)) {
    errors.partnerUsername = 'آیدی کانال مقابل را وارد کنید.';
  }
  if (!input.bannerTitle.trim()) {
    errors.bannerTitle = 'عنوان بنر یا موضوع را بنویسید.';
  }
  if (!input.startAt || Number.isNaN(new Date(input.startAt).getTime())) {
    errors.startAt = 'تاریخ و ساعت انتشار معتبر نیست.';
  }
  if (!Number.isFinite(input.durationHours) || input.durationHours <= 0 || input.durationHours > 720) {
    errors.durationHours = 'مدت ماندگاری باید بین ۱ تا ۷۲۰ ساعت باشد.';
  }
  if (input.kind === 'paid_ad' && (!Number.isFinite(input.priceToman) || input.priceToman < 0)) {
    errors.priceToman = 'مبلغ تبلیغ نمی‌تواند منفی باشد.';
  }
  return { valid: Object.keys(errors).length === 0, errors };
}
