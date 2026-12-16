'use client';

import { useMemo } from 'react';
import {
  type Booking,
  type Channel,
  computeDashboardMetrics,
  computeEngagementRate,
  formatPersianNumber,
  formatToman,
} from '@/lib/domain';

interface AnalyticsViewProps {
  bookings: Booking[];
  channels: Channel[];
}

export default function AnalyticsView({ bookings, channels }: AnalyticsViewProps) {
  const metrics = useMemo(
    () => computeDashboardMetrics(bookings, channels),
    [bookings, channels]
  );

  const ownChannelStats = useMemo(() => {
    const own = channels.filter((c) => c.ownership === 'own');
    return own.map((ch) => {
      const chBookings = bookings.filter(
        (b) => b.ownChannelId === ch.id && b.status !== 'cancelled'
      );
      const revenue = chBookings
        .filter((b) => b.kind === 'paid_ad' && b.paymentStatus === 'paid')
        .reduce((sum, b) => sum + b.priceToman, 0);
      const pending = chBookings
        .filter((b) => b.kind === 'paid_ad' && b.paymentStatus !== 'paid')
        .reduce((sum, b) => sum + b.priceToman, 0);
      const exchanges = chBookings.filter((b) => b.kind === 'exchange').length;
      const paidAds = chBookings.filter((b) => b.kind === 'paid_ad').length;

      return {
        channel: ch,
        revenue,
        pending,
        exchanges,
        paidAds,
        engagement: computeEngagementRate(ch.avgViews24h, ch.members),
      };
    });
  }, [bookings, channels]);

  const maxRevenue = useMemo(
    () => Math.max(1, ...ownChannelStats.map((s) => s.revenue + s.pending)),
    [ownChannelStats]
  );

  const topPartners = useMemo(() => {
    return [...channels]
      .filter((c) => c.ownership === 'partner')
      .sort(
        (a, b) =>
          computeEngagementRate(b.avgViews24h, b.members) -
          computeEngagementRate(a.avgViews24h, a.members)
      );
  }, [channels]);

  return (
    <div className="space-y-6">
      {/* Financial summary row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            درآمد قطعی تبلیغات
          </p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
            {formatToman(metrics.totalRevenueToman)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            از {formatPersianNumber(metrics.completedAdCount + metrics.liveCount)} نوبت ثبت‌شده
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            مطالبات در انتظار تسویه
          </p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-amber-700 dark:text-amber-400">
            {formatToman(metrics.pendingPaymentToman)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            شامل بیعانه و تسویه‌نشده
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            تبادل‌های انجام‌شده
          </p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {formatPersianNumber(metrics.completedExchangeCount)} مورد
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {formatPersianNumber(metrics.scheduledCount)} نوبت در صف انتشار
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            شبکه کانال‌های ثبت‌شده
          </p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {formatPersianNumber(metrics.ownChannelsCount + metrics.partnerChannelsCount)} کانال
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {formatPersianNumber(metrics.ownChannelsCount)} میزبان ·{' '}
            {formatPersianNumber(metrics.partnerChannelsCount)} همکار
          </p>
        </div>
      </div>

      {/* Breakdown by own channel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            عملکرد مالی و تبادل کانال‌های من
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            مقایسه درآمد تسویه‌شده، مطالبات باز و تعداد تبادل‌ها به تفکیک کانال میزبان
          </p>

          {ownChannelStats.length === 0 ? (
            <p className="mt-6 text-sm text-slate-500 dark:text-slate-400">
              هنوز کانال میزبانی ثبت نشده است.
            </p>
          ) : (
            <div className="mt-5 space-y-5">
              {ownChannelStats.map((item) => {
                const paidPct = Math.round((item.revenue / maxRevenue) * 100);
                const pendingPct = Math.round((item.pending / maxRevenue) * 100);
                return (
                  <div
                    key={item.channel.id}
                    className="space-y-2 pb-4 border-b border-slate-100 dark:border-slate-800 last:border-b-0 last:pb-0"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {item.channel.title}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                          <span className="font-mono" dir="ltr">
                            {item.channel.username}
                          </span>
                          <span className="mx-1.5" aria-hidden="true">
                            ·
                          </span>
                          {formatPersianNumber(item.paidAds)} تبلیغ
                          <span className="mx-1.5" aria-hidden="true">
                            ·
                          </span>
                          {formatPersianNumber(item.exchanges)} تبادل
                          <span className="mx-1.5" aria-hidden="true">
                            ·
                          </span>
                          نرخ تعامل {formatPersianNumber(item.engagement)}٪
                        </p>
                      </div>
                      <div className="text-left tabular-nums">
                        <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                          {formatToman(item.revenue)}
                        </p>
                        {item.pending > 0 && (
                          <p className="text-xs text-amber-600 dark:text-amber-400">
                            + {formatToman(item.pending)} طلب باز
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
                      {paidPct > 0 && (
                        <div
                          className="h-full bg-emerald-600 dark:bg-emerald-500"
                          style={{ width: `${paidPct}%` }}
                        />
                      )}
                      {pendingPct > 0 && (
                        <div
                          className="h-full bg-amber-500 dark:bg-amber-400"
                          style={{ width: `${pendingPct}%` }}
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Partner engagement ranking */}
        <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            رتبه‌بندی کانال‌های همکار بر اساس بازدهی
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            نسبت میانگین بازدید ۲۴ ساعته به تعداد اعضای کانال
          </p>

          {topPartners.length === 0 ? (
            <p className="mt-6 text-sm text-slate-500 dark:text-slate-400">
              کانال همکاری ثبت نشده است.
            </p>
          ) : (
            <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
              {topPartners.map((ch, idx) => {
                const rate = computeEngagementRate(ch.avgViews24h, ch.members);
                return (
                  <div
                    key={ch.id}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {formatPersianNumber(idx + 1)}. {ch.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                        <span className="font-mono" dir="ltr">
                          {ch.username}
                        </span>
                        <span className="mx-1.5" aria-hidden="true">
                          ·
                        </span>
                        {formatPersianNumber(ch.avgViews24h)} بازدید
                      </p>
                    </div>
                    <div className="text-left shrink-0 tabular-nums">
                      <p className="text-sm font-bold text-orange-600 dark:text-orange-400">
                        {formatPersianNumber(rate)}٪
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        امتیاز {formatPersianNumber(ch.trustScore)} از ۵
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
