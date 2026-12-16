'use client';

import { Download, Moon, RotateCcw, ShieldCheck, Sun, Upload, X } from 'lucide-react';
import type { EitaaEnvironmentInfo } from '@/lib/eitaa-sdk';
import type { InitDataVerificationResult } from '@/lib/eitaa-auth';

interface SettingsSheetProps {
  open: boolean;
  isDark: boolean;
  eitaaEnv: EitaaEnvironmentInfo;
  serverAuth: (InitDataVerificationResult & { mode: string }) | null;
  onToggleTheme: () => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
  onResetDemo: () => void;
  onClose: () => void;
}

export default function SettingsSheet({
  open,
  isDark,
  eitaaEnv,
  serverAuth,
  onToggleTheme,
  onExportBackup,
  onImportBackup,
  onResetDemo,
  onClose,
}: SettingsSheetProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-xs sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-sheet-title"
    >
      <div className="w-full max-w-lg max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl">
        <div className="sm:hidden w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-3 shrink-0" />

        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-6 py-4 shrink-0">
          <h2
            id="settings-sheet-title"
            className="text-lg font-bold text-slate-900 dark:text-slate-100"
          >
            تنظیمات برنامک و اتصال ایتا
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن تنظیمات"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-6 space-y-6">
          {/* Theme switch */}
          <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 dark:border-slate-800 p-4">
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                پوسته ظاهری برنامک
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                هماهنگ با تم ایتا یا انتخاب دستی حالت روشن و تاریک
              </p>
            </div>
            <button
              type="button"
              onClick={onToggleTheme}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors whitespace-nowrap"
            >
              {isDark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-slate-700" />}
              <span>{isDark ? 'تغییر به روشن' : 'تغییر به تاریک'}</span>
            </button>
          </div>

          {/* Eitaa SDK Status */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-orange-600 dark:text-orange-400" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                وضعیت کیت توسعه ایتا (Eitaa.WebApp)
              </h3>
            </div>

            <dl className="grid grid-cols-2 gap-3 text-xs pt-1">
              <div className="rounded-lg bg-slate-50 dark:bg-slate-950 p-2.5">
                <dt className="text-slate-500 dark:text-slate-400">اسکریپت SDK</dt>
                <dd className="mt-1 font-semibold text-slate-900 dark:text-slate-100">
                  {eitaaEnv.sdkLoaded ? 'بارگذاری شده' : 'در حال انتظار'}
                </dd>
              </div>
              <div className="rounded-lg bg-slate-50 dark:bg-slate-950 p-2.5">
                <dt className="text-slate-500 dark:text-slate-400">محیط اجرا</dt>
                <dd className="mt-1 font-semibold text-slate-900 dark:text-slate-100">
                  {eitaaEnv.inEitaaRuntime ? `درون ایتا (${eitaaEnv.platform})` : 'مرورگر وب'}
                </dd>
              </div>
              <div className="rounded-lg bg-slate-50 dark:bg-slate-950 p-2.5">
                <dt className="text-slate-500 dark:text-slate-400">نسخه WebApp</dt>
                <dd className="mt-1 font-mono font-semibold text-slate-900 dark:text-slate-100" dir="ltr">
                  v{eitaaEnv.version}
                </dd>
              </div>
              <div className="rounded-lg bg-slate-50 dark:bg-slate-950 p-2.5">
                <dt className="text-slate-500 dark:text-slate-400">اعتبارسنجی initData</dt>
                <dd className="mt-1 font-semibold text-slate-900 dark:text-slate-100">
                  {serverAuth?.ok
                    ? 'تأییدشده در سرور'
                    : serverAuth?.mode === 'unconfigured'
                    ? 'نیازمند توکن ربات'
                    : 'حالت پیش‌نمایش'}
                </dd>
              </div>
            </dl>

            {serverAuth?.user && (
              <p className="text-xs text-slate-600 dark:text-slate-300 pt-1">
                کاربر ایتا: {serverAuth.user.first_name} {serverAuth.user.last_name || ''}{' '}
                {serverAuth.user.username ? `(@${serverAuth.user.username})` : ''}
              </p>
            )}
          </div>

          {/* Backup & Restore */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              پشتیبان‌گیری و مدیریت داده‌ها
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={onExportBackup}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                <Download className="h-4 w-4" />
                <span>دانلود فایل پشتیبان (JSON)</span>
              </button>

              <label className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer">
                <Upload className="h-4 w-4" />
                <span>بازیابی از فایل پشتیبان</span>
                <input
                  type="file"
                  accept="application/json"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) onImportBackup(file);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>

            <button
              type="button"
              onClick={onResetDemo}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/60 dark:bg-red-950/30 px-4 py-2 text-xs font-semibold text-red-700 dark:text-red-400 hover:bg-red-100/70 dark:hover:bg-red-950/50 transition-colors"
            >
              <RotateCcw className="h-4 w-4" />
              <span>بازنشانی داده‌ها به نمونه اولیه</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
