'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import { AlertCircle, X } from 'lucide-react';
import {
  type Booking,
  type BookingKind,
  type BookingStatus,
  type Channel,
  type ExchangeMode,
  type PaymentStatus,
  EXCHANGE_MODE_LABELS,
  BOOKING_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
  findBookingConflicts,
  normalizeUsername,
  validateBookingInput,
  formatPersianDateTime,
} from '@/lib/domain';
import { getEitaaWebApp, getEitaaEnvironment } from '@/lib/eitaa-sdk';

interface BookingModalProps {
  open: boolean;
  editingBooking: Booking | null;
  channels: Channel[];
  existingBookings: Booking[];
  onSave: (booking: Booking) => void;
  onClose: () => void;
}

function toLocalDateTimeInput(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function BookingModal({
  open,
  editingBooking,
  channels,
  existingBookings,
  onSave,
  onClose,
}: BookingModalProps) {
  const ownChannels = useMemo(
    () => channels.filter((c) => c.ownership === 'own'),
    [channels]
  );
  const partnerChannels = useMemo(
    () => channels.filter((c) => c.ownership === 'partner'),
    [channels]
  );

  const [kind, setKind] = useState<BookingKind>(() => editingBooking?.kind || 'paid_ad');
  const [exchangeMode, setExchangeMode] = useState<ExchangeMode>(
    () => editingBooking?.exchangeMode || 'night'
  );
  const [ownChannelId, setOwnChannelId] = useState(
    () => editingBooking?.ownChannelId || ownChannels[0]?.id || ''
  );
  const [partnerChannelId, setPartnerChannelId] = useState(
    () => editingBooking?.partnerChannelId || ''
  );
  const [partnerTitle, setPartnerTitle] = useState(() => editingBooking?.partnerTitle || '');
  const [partnerUsername, setPartnerUsername] = useState(
    () => editingBooking?.partnerUsername || ''
  );
  const [partnerAdminUsername, setPartnerAdminUsername] = useState(
    () => editingBooking?.partnerAdminUsername || ''
  );
  const [bannerTitle, setBannerTitle] = useState(() => editingBooking?.bannerTitle || '');
  const [postLink, setPostLink] = useState(() => editingBooking?.postLink || '');
  const [startAtLocal, setStartAtLocal] = useState(() => {
    if (editingBooking) return toLocalDateTimeInput(editingBooking.startAt);
    const defaultStart = new Date(Date.now() + 2 * 3600 * 1000);
    defaultStart.setMinutes(0, 0, 0);
    return toLocalDateTimeInput(defaultStart.toISOString());
  });
  const [durationHours, setDurationHours] = useState(() => editingBooking?.durationHours || 4);
  const [status, setStatus] = useState<BookingStatus>(() => editingBooking?.status || 'scheduled');
  const [priceToman, setPriceToman] = useState(() => editingBooking?.priceToman ?? 500000);
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>(
    () => editingBooking?.paymentStatus || 'unpaid'
  );
  const [targetViews, setTargetViews] = useState(() =>
    editingBooking?.targetViews ? String(editingBooking.targetViews) : ''
  );
  const [actualViews, setActualViews] = useState(() =>
    editingBooking?.actualViews ? String(editingBooking.actualViews) : ''
  );
  const [notes, setNotes] = useState(() => editingBooking?.notes || '');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const formRef = useRef<HTMLFormElement>(null);

  // Sync Eitaa BackButton, MainButton & ClosingConfirmation while modal is open
  useEffect(() => {
    if (!open) return;
    const wa = getEitaaWebApp();
    const env = getEitaaEnvironment();
    if (!wa || !env.inEitaaRuntime) return;

    const handleBack = () => onClose();
    const handleMainClick = () => {
      formRef.current?.requestSubmit();
    };
    try {
      wa.enableClosingConfirmation();
      wa.BackButton.show();
      wa.BackButton.onClick(handleBack);
      wa.MainButton.setParams({
        text: editingBooking ? 'ذخیره تغییرات' : 'ثبت نوبت',
        is_visible: true,
        is_active: true,
      });
      wa.MainButton.onClick(handleMainClick);
    } catch {
      // ignore
    }
    return () => {
      try {
        wa.disableClosingConfirmation();
        wa.BackButton.offClick(handleBack);
        wa.BackButton.hide();
        wa.MainButton.offClick(handleMainClick);
        wa.MainButton.hide();
      } catch {
        // ignore
      }
    };
  }, [open, onClose, editingBooking]);

  const conflicts = useMemo(() => {
    if (!startAtLocal || !ownChannelId) return [];
    const parsed = new Date(startAtLocal);
    if (Number.isNaN(parsed.getTime())) return [];
    return findBookingConflicts(existingBookings, {
      id: editingBooking?.id,
      ownChannelId,
      startAt: parsed.toISOString(),
      durationHours: Number(durationHours) || 1,
    });
  }, [existingBookings, editingBooking?.id, ownChannelId, startAtLocal, durationHours]);

  if (!open) return null;

  const handleSelectPartnerChannel = (id: string) => {
    setPartnerChannelId(id);
    const found = partnerChannels.find((c) => c.id === id);
    if (found) {
      setPartnerTitle(found.title);
      setPartnerUsername(found.username);
      setPartnerAdminUsername(found.adminUsername || '');
    }
  };

  const handleKindChange = (nextKind: BookingKind) => {
    setKind(nextKind);
    if (nextKind === 'exchange') {
      setPriceToman(0);
      setPaymentStatus('barter');
      if (durationHours === 4) setDurationHours(10);
    } else {
      setPaymentStatus('unpaid');
      if (priceToman === 0) setPriceToman(500000);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const startIso = startAtLocal ? new Date(startAtLocal).toISOString() : '';
    const check = validateBookingInput({
      kind,
      ownChannelId,
      partnerTitle,
      partnerUsername,
      bannerTitle,
      startAt: startIso,
      durationHours: Number(durationHours),
      priceToman: kind === 'paid_ad' ? Number(priceToman) : 0,
    });

    if (!check.valid) {
      setErrors(check.errors);
      return;
    }

    const booking: Booking = {
      id: editingBooking?.id || `bk-${Date.now()}`,
      kind,
      exchangeMode: kind === 'exchange' ? exchangeMode : undefined,
      ownChannelId,
      partnerChannelId: partnerChannelId || undefined,
      partnerTitle: partnerTitle.trim(),
      partnerUsername: normalizeUsername(partnerUsername),
      partnerAdminUsername: partnerAdminUsername.trim()
        ? normalizeUsername(partnerAdminUsername)
        : undefined,
      bannerTitle: bannerTitle.trim(),
      postLink: postLink.trim() || undefined,
      startAt: startIso,
      durationHours: Number(durationHours),
      status,
      priceToman: kind === 'paid_ad' ? Number(priceToman) : 0,
      paymentStatus: kind === 'exchange' ? 'barter' : paymentStatus,
      targetViews: targetViews ? Number(targetViews) : undefined,
      actualViews: actualViews ? Number(actualViews) : undefined,
      notes: notes.trim() || undefined,
      createdAt: editingBooking?.createdAt || new Date().toISOString(),
    };

    onSave(booking);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-xs sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-modal-title"
    >
      <div className="w-full max-w-2xl max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl">
        <div className="sm:hidden w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-3 shrink-0" />

        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-6 py-4 shrink-0">
          <h2
            id="booking-modal-title"
            className="text-lg font-bold text-slate-900 dark:text-slate-100"
          >
            {editingBooking ? 'ویرایش نوبت تبلیغ یا تبادل' : 'ثبت نوبت تبلیغ یا تبادل جدید'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن فرم نوبت"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form ref={formRef} onSubmit={handleSubmit} className="overflow-y-auto p-6 space-y-5">
          {/* Kind segmented selector */}
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => handleKindChange('paid_ad')}
              className={`min-h-[44px] rounded-lg text-sm font-semibold transition-colors ${
                kind === 'paid_ad'
                  ? 'bg-white dark:bg-slate-900 text-orange-600 dark:text-orange-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              تبلیغ پولی (تعرفه‌ای)
            </button>
            <button
              type="button"
              onClick={() => handleKindChange('exchange')}
              className={`min-h-[44px] rounded-lg text-sm font-semibold transition-colors ${
                kind === 'exchange'
                  ? 'bg-white dark:bg-slate-900 text-orange-600 dark:text-orange-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              تبادل کانال (دوتایی / شبانه / لیستی)
            </button>
          </div>

          {/* Conflict banner */}
          {conflicts.length > 0 && (
            <div className="flex items-start gap-3 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 p-3.5 text-amber-900 dark:text-amber-200">
              <AlertCircle className="h-5 w-5 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <div className="text-xs leading-relaxed">
                <p className="font-bold">هشدار تداخل زمانی روی این کانال</p>
                <p className="mt-0.5">
                  هم‌زمان با «{conflicts[0].bannerTitle}» ({formatPersianDateTime(conflicts[0].startAt)}) هم‌پوشانی دارد.
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="bk-own-channel"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                کانال میزبان (کانال خودم) *
              </label>
              <select
                id="bk-own-channel"
                value={ownChannelId}
                onChange={(e) => setOwnChannelId(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
              >
                <option value="">انتخاب کنید...</option>
                {ownChannels.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title} ({c.username})
                  </option>
                ))}
              </select>
              {errors.ownChannelId && (
                <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.ownChannelId}</p>
              )}
            </div>

            {kind === 'exchange' ? (
              <div>
                <label
                  htmlFor="bk-exchange-mode"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  نوع تبادل
                </label>
                <select
                  id="bk-exchange-mode"
                  value={exchangeMode}
                  onChange={(e) => setExchangeMode(e.target.value as ExchangeMode)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
                >
                  {Object.entries(EXCHANGE_MODE_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label
                  htmlFor="bk-status"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  وضعیت اجرا
                </label>
                <select
                  id="bk-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as BookingStatus)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
                >
                  {Object.entries(BOOKING_STATUS_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Quick-fill from partner directory */}
          {partnerChannels.length > 0 && (
            <div>
              <label
                htmlFor="bk-partner-select"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                انتخاب سریع از کانال‌های همکار (اختیاری)
              </label>
              <select
                id="bk-partner-select"
                value={partnerChannelId}
                onChange={(e) => handleSelectPartnerChannel(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
              >
                <option value="">وارد کردن دستی مشخصات کانال مقابل...</option>
                {partnerChannels.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title} ({c.username})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="bk-partner-title"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                نام کانال مقابل / سفارش‌دهنده *
              </label>
              <input
                id="bk-partner-title"
                type="text"
                value={partnerTitle}
                onChange={(e) => setPartnerTitle(e.target.value)}
                placeholder="مثلاً: باشگاه کتاب‌خوانی سپهر"
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
              {errors.partnerTitle && (
                <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.partnerTitle}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="bk-partner-username"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                آیدی کانال مقابل *
              </label>
              <input
                id="bk-partner-username"
                type="text"
                dir="ltr"
                value={partnerUsername}
                onChange={(e) => setPartnerUsername(e.target.value)}
                placeholder="@sepehr_ketab"
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
              {errors.partnerUsername && (
                <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.partnerUsername}</p>
              )}
            </div>
          </div>

          <div>
            <label
              htmlFor="bk-banner-title"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              عنوان بنر یا موضوع تبلیغ *
            </label>
            <input
              id="bk-banner-title"
              type="text"
              value={bannerTitle}
              onChange={(e) => setBannerTitle(e.target.value)}
              placeholder="مثلاً: تخفیف ویژه دوره آموزش طراحی رابط کاربری"
              className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
            {errors.bannerTitle && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.bannerTitle}</p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="bk-start-at"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                زمان انتشار *
              </label>
              <input
                id="bk-start-at"
                type="datetime-local"
                dir="ltr"
                value={startAtLocal}
                onChange={(e) => setStartAtLocal(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
              {errors.startAt && (
                <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.startAt}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="bk-duration"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                مدت ماندگاری پست (ساعت) *
              </label>
              <input
                id="bk-duration"
                type="number"
                min={1}
                max={720}
                value={durationHours}
                onChange={(e) => setDurationHours(Number(e.target.value))}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
              {errors.durationHours && (
                <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.durationHours}</p>
              )}
            </div>
          </div>

          {kind === 'paid_ad' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="bk-price"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  تعرفه تبلیغ (تومان)
                </label>
                <input
                  id="bk-price"
                  type="number"
                  min={0}
                  step={50000}
                  value={priceToman}
                  onChange={(e) => setPriceToman(Number(e.target.value))}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
                {errors.priceToman && (
                  <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.priceToman}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="bk-payment-status"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  وضعیت پرداخت
                </label>
                <select
                  id="bk-payment-status"
                  value={paymentStatus}
                  onChange={(e) => setPaymentStatus(e.target.value as PaymentStatus)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
                >
                  {(['unpaid', 'deposit', 'paid'] as PaymentStatus[]).map((p) => (
                    <option key={p} value={p}>
                      {PAYMENT_STATUS_LABELS[p]}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {kind === 'exchange' && (
            <div>
              <label
                htmlFor="bk-exchange-status"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                وضعیت نوبت تبادل
              </label>
              <select
                id="bk-exchange-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as BookingStatus)}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
              >
                {Object.entries(BOOKING_STATUS_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="bk-admin-id"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                آیدی ادمین هماهنگی
              </label>
              <input
                id="bk-admin-id"
                type="text"
                dir="ltr"
                value={partnerAdminUsername}
                onChange={(e) => setPartnerAdminUsername(e.target.value)}
                placeholder="@admin_id"
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>

            <div>
              <label
                htmlFor="bk-target-views"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                بازدید تعهدی
              </label>
              <input
                id="bk-target-views"
                type="number"
                min={0}
                value={targetViews}
                onChange={(e) => setTargetViews(e.target.value)}
                placeholder="8000"
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>

            <div>
              <label
                htmlFor="bk-actual-views"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                بازدید ثبت‌شده
              </label>
              <input
                id="bk-actual-views"
                type="number"
                min={0}
                value={actualViews}
                onChange={(e) => setActualViews(e.target.value)}
                placeholder="8450"
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="bk-post-link"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              لینک پست منتشرشده در ایتا (اختیاری)
            </label>
            <input
              id="bk-post-link"
              type="url"
              dir="ltr"
              value={postLink}
              onChange={(e) => setPostLink(e.target.value)}
              placeholder="https://eitaa.com/techno_plus/4812"
              className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
          </div>

          <div>
            <label
              htmlFor="bk-notes"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              یادداشت و شرایط هماهنگی
            </label>
            <textarea
              id="bk-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="مثلاً: شرط پست آخر، بدون ریمو تا ۸ صبح..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 px-5 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              انصراف
            </button>
            <button
              type="submit"
              className="min-h-[44px] rounded-xl bg-orange-600 hover:bg-orange-700 px-6 py-2 text-sm font-semibold text-white transition-colors whitespace-nowrap"
            >
              {editingBooking ? 'ذخیره تغییرات' : 'ثبت نوبت'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
