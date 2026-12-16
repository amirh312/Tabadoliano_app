'use client';

import { useState, useMemo } from 'react';
import { Check, Copy, CheckSquare, Square, ListChecks } from 'lucide-react';
import {
  type Channel,
  computeEngagementRate,
  formatPersianNumber,
  generateExchangeListText,
} from '@/lib/domain';
import { triggerEitaaHaptic } from '@/lib/eitaa-sdk';

interface ExchangeListBuilderProps {
  channels: Channel[];
  onNotify: (msg: string) => void;
}

export default function ExchangeListBuilder({
  channels,
  onNotify,
}: ExchangeListBuilderProps) {
  const ownChannels = useMemo(
    () => channels.filter((c) => c.ownership === 'own'),
    [channels]
  );
  const partnerChannels = useMemo(
    () => channels.filter((c) => c.ownership === 'partner'),
    [channels]
  );

  const [selectedOwnId, setSelectedOwnId] = useState<string>(ownChannels[0]?.id || '');
  const [selectedPartnerIds, setSelectedPartnerIds] = useState<string[]>(() =>
    partnerChannels.slice(0, 3).map((c) => c.id)
  );
  const [headerTitle, setHeaderTitle] = useState('گلچین برترین کانال‌های تخصصی ایتا');
  const [timeWindowLabel, setTimeWindowLabel] = useState('امشب از ساعت ۲۲:۰۰ تا ۰۸:۰۰ صبح');
  const [footerText, setFooterText] = useState('برای هماهنگی تبادل شبانه به ادمین پیام دهید.');
  const [copied, setCopied] = useState(false);

  const effectiveOwnChannel = ownChannels.find((c) => c.id === selectedOwnId) || ownChannels[0];

  const selectedPartners = useMemo(
    () => partnerChannels.filter((c) => selectedPartnerIds.includes(c.id)),
    [partnerChannels, selectedPartnerIds]
  );

  const generatedText = useMemo(
    () =>
      generateExchangeListText({
        headerTitle,
        footerText,
        ownChannel: effectiveOwnChannel,
        partners: selectedPartners,
        timeWindowLabel,
      }),
    [headerTitle, footerText, effectiveOwnChannel, selectedPartners, timeWindowLabel]
  );

  const togglePartner = (id: string) => {
    triggerEitaaHaptic('selection');
    setSelectedPartnerIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(generatedText);
      triggerEitaaHaptic('success');
      setCopied(true);
      onNotify('متن لیست تبادل در حافظه کپی شد.');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      onNotify('امکان کپی خودکار نبود؛ متن را به صورت دستی کپی کنید.');
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left/Start column: configuration */}
      <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-5">
        <div className="flex items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              تنظیمات لیست تبادل گروهی
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              کانال‌های حاضر در تبادل را انتخاب کنید تا متن استاندارد برای انتشار در ایتا ساخته شود.
            </p>
          </div>
          <ListChecks className="h-5 w-5 text-orange-600 dark:text-orange-400 shrink-0" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="elb-own"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              کانال میزبان (سرلیست)
            </label>
            <select
              id="elb-own"
              value={effectiveOwnChannel?.id || ''}
              onChange={(e) => setSelectedOwnId(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
            >
              {ownChannels.length === 0 && <option value="">کانال میزبانی ثبت نشده</option>}
              {ownChannels.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title} ({c.username})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="elb-time"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              بازه زمانی تبادل
            </label>
            <input
              id="elb-time"
              type="text"
              value={timeWindowLabel}
              onChange={(e) => setTimeWindowLabel(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="elb-header"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
          >
            تیتر بالای لیست
          </label>
          <input
            id="elb-header"
            type="text"
            value={headerTitle}
            onChange={(e) => setHeaderTitle(e.target.value)}
            className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              انتخاب کانال‌های همکار ({formatPersianNumber(selectedPartners.length)} کانال انتخاب شده)
            </span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setSelectedPartnerIds(partnerChannels.map((c) => c.id))}
                className="text-xs font-medium text-orange-600 dark:text-orange-400 hover:underline whitespace-nowrap"
              >
                انتخاب همه
              </button>
              <button
                type="button"
                onClick={() => setSelectedPartnerIds([])}
                className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:underline whitespace-nowrap"
              >
                پاک کردن
              </button>
            </div>
          </div>

          {partnerChannels.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
              هنوز کانال همکاری ثبت نشده است. از بخش «کانال‌ها» یک کانال همکار اضافه کنید.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              {partnerChannels.map((ch) => {
                const checked = selectedPartnerIds.includes(ch.id);
                const rate = computeEngagementRate(ch.avgViews24h, ch.members);
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => togglePartner(ch.id)}
                    aria-pressed={checked}
                    className={`w-full flex items-center justify-between gap-3 px-4 py-3 text-right transition-colors min-h-[52px] ${
                      checked
                        ? 'bg-orange-50/70 dark:bg-orange-950/25'
                        : 'bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {checked ? (
                        <CheckSquare className="h-5 w-5 text-orange-600 dark:text-orange-400 shrink-0" />
                      ) : (
                        <Square className="h-5 w-5 text-slate-400 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {ch.title}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          <span className="font-mono" dir="ltr">
                            {ch.username}
                          </span>
                          <span className="mx-1.5" aria-hidden="true">
                            ·
                          </span>
                          <span className="tabular-nums">
                            {formatPersianNumber(ch.members)} عضو
                          </span>
                          <span className="mx-1.5" aria-hidden="true">
                            ·
                          </span>
                          <span className="tabular-nums">{formatPersianNumber(rate)}٪ تعامل</span>
                        </p>
                      </div>
                    </div>
                    <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">
                      {ch.category}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div>
          <label
            htmlFor="elb-footer"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
          >
            پاورقی لیست
          </label>
          <input
            id="elb-footer"
            type="text"
            value={footerText}
            onChange={(e) => setFooterText(e.target.value)}
            className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
          />
        </div>
      </div>

      {/* Right/End column: Live Eitaa preview & copy */}
      <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4 lg:sticky lg:top-20">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            پیش‌نمایش پست خروجی در ایتا
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {formatPersianNumber(generatedText.length)} کاراکتر
          </span>
        </div>

        <pre className="whitespace-pre-wrap rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 text-sm leading-relaxed text-slate-800 dark:text-slate-200 font-sans min-h-[240px]">
          {generatedText}
        </pre>

        <button
          type="button"
          onClick={handleCopy}
          className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-orange-600 hover:bg-orange-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors"
        >
          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          <span>{copied ? 'کپی شد' : 'کپی متن لیست برای انتشار در ایتا'}</span>
        </button>
      </div>
    </div>
  );
}
