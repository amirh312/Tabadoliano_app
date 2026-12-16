'use client';

import { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import {
  type Channel,
  type ChannelCategory,
  type ChannelOwnership,
  CHANNEL_CATEGORIES,
  normalizeUsername,
  validateChannelInput,
} from '@/lib/domain';
import { getEitaaWebApp, getEitaaEnvironment } from '@/lib/eitaa-sdk';

interface ChannelModalProps {
  open: boolean;
  editingChannel: Channel | null;
  onSave: (channel: Channel) => void;
  onClose: () => void;
}

export default function ChannelModal({
  open,
  editingChannel,
  onSave,
  onClose,
}: ChannelModalProps) {
  const [title, setTitle] = useState(() => editingChannel?.title || '');
  const [username, setUsername] = useState(() => editingChannel?.username || '');
  const [ownership, setOwnership] = useState<ChannelOwnership>(
    () => editingChannel?.ownership || 'partner'
  );
  const [category, setCategory] = useState<ChannelCategory>(
    () => editingChannel?.category || 'فناوری'
  );
  const [members, setMembers] = useState(() => editingChannel?.members ?? 15000);
  const [avgViews24h, setAvgViews24h] = useState(() => editingChannel?.avgViews24h ?? 4000);
  const [adminUsername, setAdminUsername] = useState(() => editingChannel?.adminUsername || '');
  const [trustScore, setTrustScore] = useState<1 | 2 | 3 | 4 | 5>(
    () => editingChannel?.trustScore || 5
  );
  const [notes, setNotes] = useState(() => editingChannel?.notes || '');
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    const wa = getEitaaWebApp();
    const env = getEitaaEnvironment();
    if (!wa || !env.inEitaaRuntime) return;
    const handleBack = () => onClose();
    try {
      wa.BackButton.show();
      wa.BackButton.onClick(handleBack);
    } catch {
      // ignore
    }
    return () => {
      try {
        wa.BackButton.offClick(handleBack);
        wa.BackButton.hide();
      } catch {
        // ignore
      }
    };
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateChannelInput({
      title,
      username,
      members: Number(members),
      avgViews24h: Number(avgViews24h),
    });

    if (!check.valid) {
      setErrors(check.errors);
      return;
    }

    const channel: Channel = {
      id: editingChannel?.id || `ch-${Date.now()}`,
      title: title.trim(),
      username: normalizeUsername(username),
      ownership,
      category,
      members: Number(members),
      avgViews24h: Number(avgViews24h),
      adminUsername: adminUsername.trim() ? normalizeUsername(adminUsername) : undefined,
      trustScore,
      notes: notes.trim() || undefined,
      createdAt: editingChannel?.createdAt || new Date().toISOString(),
    };

    onSave(channel);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-xs sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="channel-modal-title"
    >
      <div className="w-full max-w-xl max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl">
        <div className="sm:hidden w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-3 shrink-0" />

        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-6 py-4 shrink-0">
          <h2
            id="channel-modal-title"
            className="text-lg font-bold text-slate-900 dark:text-slate-100"
          >
            {editingChannel ? 'ویرایش مشخصات کانال' : 'افزودن کانال ایتا'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن فرم کانال"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto p-6 space-y-5">
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setOwnership('own')}
              className={`min-h-[44px] rounded-lg text-sm font-semibold transition-colors ${
                ownership === 'own'
                  ? 'bg-white dark:bg-slate-900 text-orange-600 dark:text-orange-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              کانال خودم (میزبان)
            </button>
            <button
              type="button"
              onClick={() => setOwnership('partner')}
              className={`min-h-[44px] rounded-lg text-sm font-semibold transition-colors ${
                ownership === 'partner'
                  ? 'bg-white dark:bg-slate-900 text-orange-600 dark:text-orange-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              کانال همکار / تبلیغ‌دهنده
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="ch-title"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                نام کانال *
              </label>
              <input
                id="ch-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="مثلاً: تکنو پلاس"
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
              {errors.title && (
                <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.title}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="ch-username"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                آیدی یا لینک کانال *
              </label>
              <input
                id="ch-username"
                type="text"
                dir="ltr"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="@techno_plus"
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
              {errors.username && (
                <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.username}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="ch-category"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                دسته‌بندی موضوعی
              </label>
              <select
                id="ch-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as ChannelCategory)}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
              >
                {CHANNEL_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="ch-members"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                تعداد اعضا
              </label>
              <input
                id="ch-members"
                type="number"
                min={0}
                value={members}
                onChange={(e) => setMembers(Number(e.target.value))}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
              {errors.members && (
                <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.members}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="ch-views"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                میانگین بازدید ۲۴ ساعته
              </label>
              <input
                id="ch-views"
                type="number"
                min={0}
                value={avgViews24h}
                onChange={(e) => setAvgViews24h(Number(e.target.value))}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
              {errors.avgViews24h && (
                <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.avgViews24h}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="ch-admin"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                آیدی ادمین کانال
              </label>
              <input
                id="ch-admin"
                type="text"
                dir="ltr"
                value={adminUsername}
                onChange={(e) => setAdminUsername(e.target.value)}
                placeholder="@admin_handle"
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>

            <div>
              <label
                htmlFor="ch-trust"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                امتیاز خوش‌قولی و بازدهی (۱ تا ۵)
              </label>
              <select
                id="ch-trust"
                value={trustScore}
                onChange={(e) => setTrustScore(Number(e.target.value) as 1 | 2 | 3 | 4 | 5)}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
              >
                <option value={5}>۵ — عالی و منظم</option>
                <option value={4}>۴ — خوب</option>
                <option value={3}>۳ — متوسط</option>
                <option value={2}>۲ — نیاز به پیگیری</option>
                <option value={1}>۱ — ضعیف</option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="ch-notes"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              توضیحات ادمین
            </label>
            <textarea
              id="ch-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="ساعات مناسب تبادل، تعرفه مصوب، نکات قرارداد..."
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
              {editingChannel ? 'به‌روزرسانی کانال' : 'ثبت کانال'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
