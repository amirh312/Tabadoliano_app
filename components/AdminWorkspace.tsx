'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  AlertTriangle,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Megaphone,
  Pencil,
  Plus,
  Search,
  Settings,
  Trash2,
  Users,
  XCircle,
  BarChart3,
  ListChecks,
  Repeat,
} from 'lucide-react';
import {
  type Booking,
  type BookingStatus,
  type Channel,
  BOOKING_STATUS_LABELS,
  EXCHANGE_MODE_LABELS,
  PAYMENT_STATUS_LABELS,
  buildEitaaUrl,
  computeDashboardMetrics,
  computeEndAt,
  computeEngagementRate,
  findBookingConflicts,
  formatPersianDateTime,
  formatPersianNumber,
  formatRemainingTime,
  formatToman,
  generateBookingReceiptText,
  isDueForRemoval,
  isEndingSoon,
} from '@/lib/domain';
import {
  STORAGE_KEY_BOOKINGS,
  STORAGE_KEY_CHANNELS,
  STORAGE_KEY_THEME,
  buildSeedBookings,
  buildSeedChannels,
} from '@/lib/seed-data';
import {
  type EitaaEnvironmentInfo,
  getEitaaEnvironment,
  getEitaaWebApp,
  initEitaaMiniApp,
  openInEitaa,
  syncEitaaChromeColors,
  triggerEitaaHaptic,
} from '@/lib/eitaa-sdk';
import type { InitDataVerificationResult } from '@/lib/eitaa-auth';
import BookingModal from './BookingModal';
import ChannelModal from './ChannelModal';
import ExchangeListBuilder from './ExchangeListBuilder';
import AnalyticsView from './AnalyticsView';
import SettingsSheet from './SettingsSheet';
import ConfirmDialog from './ConfirmDialog';

type NavTab = 'schedule' | 'channels' | 'list-builder' | 'analytics';
type ScheduleFilter = 'all' | 'due_removal' | 'live' | 'scheduled' | 'completed';
type KindFilter = 'all' | 'paid_ad' | 'exchange';

export default function AdminWorkspace() {
  const [hydrated, setHydrated] = useState(false);
  const [activeTab, setActiveTab] = useState<NavTab>('schedule');
  const [channels, setChannels] = useState<Channel[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Filters
  const [scheduleFilter, setScheduleFilter] = useState<ScheduleFilter>('all');
  const [kindFilter, setKindFilter] = useState<KindFilter>('all');
  const [channelOwnershipFilter, setChannelOwnershipFilter] = useState<'all' | 'own' | 'partner'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Modals & Drawers
  const [bookingModalOpen, setBookingModalOpen] = useState(false);
  const [editingBooking, setEditingBooking] = useState<Booking | null>(null);
  const [channelModalOpen, setChannelModalOpen] = useState(false);
  const [editingChannel, setEditingChannel] = useState<Channel | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Confirm Dialog state (browser fallback + unified delete/reset confirm)
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    message: string;
    confirmLabel: string;
    destructive: boolean;
    onConfirm: () => void;
  } | null>(null);

  // Theme & Eitaa SDK state
  const [isDark, setIsDark] = useState(false);
  const [eitaaEnv, setEitaaEnv] = useState<EitaaEnvironmentInfo>({
    sdkLoaded: false,
    inEitaaRuntime: false,
    version: '0.0',
    platform: 'browser',
    colorScheme: 'light',
    hasInitData: false,
  });
  const [serverAuth, setServerAuth] = useState<
    (InitDataVerificationResult & { mode: string }) | null
  >(null);

  // Toast feedback
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(null), 3200);
    return () => clearTimeout(t);
  }, [toastMsg]);

  // Initial load: localStorage + Eitaa JS SDK init + theme sync
  useEffect(() => {
    let active = true;

    const hydrateWorkspace = async () => {
      try {
        const savedChannels = localStorage.getItem(STORAGE_KEY_CHANNELS);
        const savedBookings = localStorage.getItem(STORAGE_KEY_BOOKINGS);

        const parsedChannels: Channel[] = savedChannels
          ? JSON.parse(savedChannels)
          : buildSeedChannels();
        const parsedBookings: Booking[] = savedBookings
          ? JSON.parse(savedBookings)
          : buildSeedBookings();

        if (!savedChannels) {
          localStorage.setItem(STORAGE_KEY_CHANNELS, JSON.stringify(parsedChannels));
        }
        if (!savedBookings) {
          localStorage.setItem(STORAGE_KEY_BOOKINGS, JSON.stringify(parsedBookings));
        }

        if (!active) return;
        setChannels(Array.isArray(parsedChannels) ? parsedChannels : buildSeedChannels());
        setBookings(Array.isArray(parsedBookings) ? parsedBookings : buildSeedBookings());
      } catch {
        if (!active) return;
        setChannels(buildSeedChannels());
        setBookings(buildSeedBookings());
      }

      const env = initEitaaMiniApp();
      if (!active) return;
      setEitaaEnv(env);

      const savedTheme = localStorage.getItem(STORAGE_KEY_THEME);
      const initialDark =
        savedTheme === 'dark'
          ? true
          : savedTheme === 'light'
          ? false
          : env.colorScheme === 'dark';

      setIsDark(initialDark);
      document.documentElement.classList.toggle('dark', initialDark);
      syncEitaaChromeColors(initialDark);

      const wa = getEitaaWebApp();
      if (wa?.initData) {
        try {
          const r = await fetch('/api/eitaa/verify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ initData: wa.initData }),
          });
          const data = await r.json();
          if (active) setServerAuth(data);
        } catch {
          // ignore network failure
        }
      } else if (active) {
        setServerAuth({
          ok: false,
          mode: 'preview',
          reason: 'پیش‌نمایش مرورگر',
        });
      }

      if (active) setHydrated(true);
    };

    void hydrateWorkspace();

    const wa = getEitaaWebApp();

    // Listen to Eitaa themeChanged & settingsButtonClicked events
    const handleThemeChanged = () => {
      const updated = getEitaaEnvironment();
      setEitaaEnv(updated);
      const nextDark = updated.colorScheme === 'dark';
      setIsDark(nextDark);
      document.documentElement.classList.toggle('dark', nextDark);
      syncEitaaChromeColors(nextDark);
    };

    const handleSettingsClick = () => {
      setSettingsOpen(true);
    };

    if (wa) {
      try {
        wa.onEvent('themeChanged', handleThemeChanged);
        wa.SettingsButton?.onClick(handleSettingsClick);
      } catch {
        // ignore
      }
    }

    const timer = setInterval(() => setNowMs(Date.now()), 30000);

    return () => {
      active = false;
      clearInterval(timer);
      if (wa) {
        try {
          wa.offEvent('themeChanged', handleThemeChanged);
          wa.SettingsButton?.offClick(handleSettingsClick);
        } catch {
          // ignore
        }
      }
    };
  }, []);

  // Persist changes
  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_KEY_CHANNELS, JSON.stringify(channels));
    } catch {
      // ignore quota error
    }
  }, [channels, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_KEY_BOOKINGS, JSON.stringify(bookings));
    } catch {
      // ignore quota error
    }
  }, [bookings, hydrated]);

  const handleToggleTheme = () => {
    triggerEitaaHaptic('selection');
    setIsDark((prev) => {
      const next = !prev;
      document.documentElement.classList.toggle('dark', next);
      localStorage.setItem(STORAGE_KEY_THEME, next ? 'dark' : 'light');
      syncEitaaChromeColors(next);
      return next;
    });
  };

  const askConfirm = (opts: {
    title: string;
    message: string;
    confirmLabel: string;
    destructive?: boolean;
    onConfirm: () => void;
  }) => {
    const wa = getEitaaWebApp();
    if (wa && eitaaEnv.inEitaaRuntime) {
      try {
        wa.showConfirm(opts.message, (confirmed) => {
          if (confirmed) opts.onConfirm();
        });
        return;
      } catch {
        // fallback to in-app dialog
      }
    }
    setConfirmState({
      open: true,
      title: opts.title,
      message: opts.message,
      confirmLabel: opts.confirmLabel,
      destructive: Boolean(opts.destructive),
      onConfirm: () => {
        setConfirmState(null);
        opts.onConfirm();
      },
    });
  };

  // Channel CRUD
  const handleSaveChannel = (channel: Channel) => {
    triggerEitaaHaptic('success');
    setChannels((prev) => {
      const exists = prev.some((c) => c.id === channel.id);
      return exists ? prev.map((c) => (c.id === channel.id ? channel : c)) : [channel, ...prev];
    });
    setChannelModalOpen(false);
    setEditingChannel(null);
    showToast(`کانال «${channel.title}» ذخیره شد.`);
  };

  const handleDeleteChannel = (channel: Channel) => {
    askConfirm({
      title: 'حذف کانال',
      message: `آیا از حذف کانال «${channel.title}» مطمئن هستید؟ نوبت‌های قبلی این کانال حفظ می‌شوند.`,
      confirmLabel: 'حذف کانال',
      destructive: true,
      onConfirm: () => {
        triggerEitaaHaptic('warning');
        setChannels((prev) => prev.filter((c) => c.id !== channel.id));
        showToast(`کانال «${channel.title}» حذف شد.`);
      },
    });
  };

  // Booking CRUD
  const handleSaveBooking = (booking: Booking) => {
    triggerEitaaHaptic('success');
    setBookings((prev) => {
      const exists = prev.some((b) => b.id === booking.id);
      return exists ? prev.map((b) => (b.id === booking.id ? booking : b)) : [booking, ...prev];
    });
    setBookingModalOpen(false);
    setEditingBooking(null);
    showToast(`نوبت «${booking.bannerTitle}» ثبت شد.`);
  };

  const handleUpdateBookingStatus = (booking: Booking, nextStatus: BookingStatus) => {
    triggerEitaaHaptic('medium');
    setBookings((prev) =>
      prev.map((b) => (b.id === booking.id ? { ...b, status: nextStatus } : b))
    );
    showToast(`وضعیت «${booking.bannerTitle}» به ${BOOKING_STATUS_LABELS[nextStatus]} تغییر یافت.`);
  };

  const handleDeleteBooking = (booking: Booking) => {
    askConfirm({
      title: 'حذف نوبت',
      message: `نوبت «${booking.bannerTitle}» برای همیشه حذف شود؟`,
      confirmLabel: 'حذف نوبت',
      destructive: true,
      onConfirm: () => {
        triggerEitaaHaptic('warning');
        setBookings((prev) => prev.filter((b) => b.id !== booking.id));
        showToast(`نوبت «${booking.bannerTitle}» حذف شد.`);
      },
    });
  };

  const handleCopyBookingReceipt = async (booking: Booking) => {
    const ownChannel = channels.find((c) => c.id === booking.ownChannelId);
    const text = generateBookingReceiptText(booking, ownChannel);
    try {
      await navigator.clipboard.writeText(text);
      triggerEitaaHaptic('success');
      showToast('متن تاییدیه نوبت کپی شد.');
    } catch {
      showToast('خطا در کپی متن تاییدیه.');
    }
  };

  // Backup Export / Import / Reset
  const handleExportBackup = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      channels,
      bookings,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `eitaa-admin-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    triggerEitaaHaptic('success');
    showToast('فایل پشتیبان دانلود شد.');
  };

  const handleImportBackup = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (Array.isArray(parsed.channels) && Array.isArray(parsed.bookings)) {
          setChannels(parsed.channels);
          setBookings(parsed.bookings);
          triggerEitaaHaptic('success');
          showToast('اطلاعات از فایل پشتیبان بازیابی شد.');
          setSettingsOpen(false);
        } else {
          showToast('ساختار فایل پشتیبان معتبر نیست.');
        }
      } catch {
        showToast('خواندن فایل JSON ناموفق بود.');
      }
    };
    reader.readAsText(file);
  };

  const handleResetDemo = () => {
    askConfirm({
      title: 'بازنشانی به داده‌های نمونه',
      message: 'تمام کانال‌ها و نوبت‌های فعلی با داده‌های نمونه اولیه جایگزین می‌شوند. ادامه می‌دهید؟',
      confirmLabel: 'بازنشانی',
      destructive: true,
      onConfirm: () => {
        const seedC = buildSeedChannels();
        const seedB = buildSeedBookings();
        setChannels(seedC);
        setBookings(seedB);
        triggerEitaaHaptic('warning');
        setSettingsOpen(false);
        showToast('داده‌ها به حالت نمونه بازنشانی شدند.');
      },
    });
  };

  const metrics = useMemo(
    () => computeDashboardMetrics(bookings, channels, nowMs),
    [bookings, channels, nowMs]
  );

  const channelMap = useMemo(() => {
    const map = new Map<string, Channel>();
    channels.forEach((c) => map.set(c.id, c));
    return map;
  }, [channels]);

  const filteredBookings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...bookings]
      .filter((b) => {
        if (kindFilter !== 'all' && b.kind !== kindFilter) return false;
        if (scheduleFilter === 'due_removal' && !isDueForRemoval(b, nowMs)) return false;
        if (scheduleFilter === 'live' && b.status !== 'live') return false;
        if (scheduleFilter === 'scheduled' && b.status !== 'scheduled') return false;
        if (scheduleFilter === 'completed' && b.status !== 'completed') return false;

        if (q) {
          const own = channelMap.get(b.ownChannelId);
          const haystack = [
            b.bannerTitle,
            b.partnerTitle,
            b.partnerUsername,
            b.partnerAdminUsername || '',
            own?.title || '',
            own?.username || '',
          ]
            .join(' ')
            .toLowerCase();
          if (!haystack.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        // Prioritize due-for-removal first, then live, then scheduled, then completed
        const rank = (bk: Booking) => {
          if (isDueForRemoval(bk, nowMs)) return 0;
          if (bk.status === 'live') return 1;
          if (bk.status === 'scheduled') return 2;
          if (bk.status === 'completed') return 3;
          return 4;
        };
        const rDiff = rank(a) - rank(b);
        if (rDiff !== 0) return rDiff;
        return new Date(b.startAt).getTime() - new Date(a.startAt).getTime();
      });
  }, [bookings, kindFilter, scheduleFilter, searchQuery, nowMs, channelMap]);

  const filteredChannels = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return channels.filter((c) => {
      if (channelOwnershipFilter !== 'all' && c.ownership !== channelOwnershipFilter) return false;
      if (q) {
        const hay = `${c.title} ${c.username} ${c.category} ${c.adminUsername || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [channels, channelOwnershipFilter, searchQuery]);

  const navItems: Array<{ id: NavTab; label: string; icon: typeof CalendarClock }> = [
    { id: 'schedule', label: 'تابلو نوبت‌ها', icon: CalendarClock },
    { id: 'channels', label: 'کانال‌ها', icon: Users },
    { id: 'list-builder', label: 'لیست‌ساز تبادل', icon: ListChecks },
    { id: 'analytics', label: 'گزارش مالی', icon: BarChart3 },
  ];

  const handleNavChange = (tab: NavTab) => {
    triggerEitaaHaptic('selection');
    setActiveTab(tab);
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 h-[52px] lg:h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-4 lg:px-8 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line Brand Title */}
        <button
          type="button"
          onClick={() => handleNavChange('schedule')}
          className="text-base lg:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0"
        >
          مدیریت تبلیغ و تبادل ایتا
        </button>

        {/* Zone 2: 4 single-line nav links (desktop) */}
        <nav
          aria-label="ناوبری اصلی"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300"
        >
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavChange(item.id)}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                  active
                    ? 'border-orange-600 text-orange-600 dark:border-orange-400 dark:text-orange-400 font-semibold'
                    : 'border-transparent hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 Primary Action */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={() => {
              triggerEitaaHaptic('light');
              setEditingBooking(null);
              setBookingModalOpen(true);
            }}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-orange-600 hover:bg-orange-700 px-3.5 lg:px-4 py-2 text-xs lg:text-sm font-semibold text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4 shrink-0" />
            <span>ثبت نوبت جدید</span>
          </button>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 lg:px-8 pt-6 pb-24 md:pb-12 space-y-6">
        {/* Workspace Hero & Toolbar Row */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h1 className="text-xl lg:text-2xl font-bold text-slate-900 dark:text-slate-100">
              {activeTab === 'schedule' && 'برنامه‌ریزی تبلیغات و تبادل‌های روزانه'}
              {activeTab === 'channels' && 'فهرست کانال‌های من و کانال‌های همکار'}
              {activeTab === 'list-builder' && 'تولید خودکار پست لیست تبادل'}
              {activeTab === 'analytics' && 'گزارش درآمد تبلیغات و بازدهی کانال‌ها'}
            </h1>
            <p className="mt-1 text-xs lg:text-sm text-slate-500 dark:text-slate-400">
              {eitaaEnv.inEitaaRuntime
                ? `متصل به برنامک ایتا · نسخه ${eitaaEnv.version}`
                : 'سامانه سازماندهی نوبت‌ها، زمان حذف پست و هماهنگی ادمین‌های ایتا'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {(activeTab === 'schedule' || activeTab === 'channels') && (
              <div className="relative flex-1 sm:flex-initial sm:w-64">
                <Search className="h-4 w-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="جستجو در نام کانال یا بنر..."
                  aria-label="جستجو"
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pr-9 pl-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>
            )}

            {activeTab === 'channels' && (
              <button
                type="button"
                onClick={() => {
                  triggerEitaaHaptic('light');
                  setEditingChannel(null);
                  setChannelModalOpen(true);
                }}
                className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="h-4 w-4 text-orange-600 dark:text-orange-400" />
                <span>افزودن کانال</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                triggerEitaaHaptic('selection');
                setSettingsOpen(true);
              }}
              aria-label="تنظیمات برنامک و اتصال ایتا"
              className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Settings className="h-4 w-4" />
              <span>تنظیمات</span>
            </button>
          </div>
        </div>

        {/* KPI Strip (Schedule View) */}
        {activeTab === 'schedule' && (
          <section aria-label="خلاصه وضعیت نوبت‌ها" className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                نوبت‌های در حال انتشار
              </p>
              <p className="mt-1.5 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
                {formatPersianNumber(metrics.liveCount)}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {formatPersianNumber(metrics.scheduledCount)} نوبت رزرو آینده
              </p>
            </div>

            <div
              className={`rounded-2xl border p-4 ${
                metrics.dueRemovalCount > 0
                  ? 'bg-amber-50/70 dark:bg-amber-950/25 border-amber-300 dark:border-amber-800'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
              }`}
            >
              <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                نیاز به حذف فوری
              </p>
              <p
                className={`mt-1.5 text-2xl font-bold tabular-nums ${
                  metrics.dueRemovalCount > 0
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                {formatPersianNumber(metrics.dueRemovalCount)}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {metrics.dueRemovalCount > 0
                  ? 'زمان ماندگاری پست به پایان رسیده'
                  : 'همه پست‌ها سر وقت هستند'}
              </p>
            </div>

            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                درآمد تسویه‌شده
              </p>
              <p className="mt-1.5 text-lg sm:text-2xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                {metrics.totalRevenueToman > 0 ? (
                  <>
                    {formatPersianNumber(metrics.totalRevenueToman)}{' '}
                    <span className="text-xs font-medium">تومان</span>
                  </>
                ) : (
                  '۰ تومان'
                )}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                طلب باز: {formatToman(metrics.pendingPaymentToman)}
              </p>
            </div>

            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                کانال‌های فعال
              </p>
              <p className="mt-1.5 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
                {formatPersianNumber(metrics.ownChannelsCount + metrics.partnerChannelsCount)}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {formatPersianNumber(metrics.ownChannelsCount)} خودم ·{' '}
                {formatPersianNumber(metrics.partnerChannelsCount)} همکار
              </p>
            </div>
          </section>
        )}

        {/* Active View Content */}
        <AnimatePresence mode="wait">
          {!hydrated ? (
            <div key="skeleton" className="space-y-3">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-24 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse"
                />
              ))}
            </div>
          ) : activeTab === 'schedule' ? (
            <motion.section
              key="schedule"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16 }}
              className="space-y-4"
            >
              {/* Segmented Filter Controls */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div
                  role="tablist"
                  aria-label="فیلتر وضعیت نوبت‌ها"
                  className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto"
                >
                  {(
                    [
                      { id: 'all', label: 'همه نوبت‌ها' },
                      {
                        id: 'due_removal',
                        label: `نیاز به حذف (${formatPersianNumber(metrics.dueRemovalCount)})`,
                      },
                      { id: 'live', label: 'منتشر شده' },
                      { id: 'scheduled', label: 'رزرو شده' },
                      { id: 'completed', label: 'تکمیل شده' },
                    ] as Array<{ id: ScheduleFilter; label: string }>
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={scheduleFilter === tab.id}
                      onClick={() => {
                        triggerEitaaHaptic('selection');
                        setScheduleFilter(tab.id);
                      }}
                      className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        scheduleFilter === tab.id
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs font-semibold'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 self-start sm:self-auto">
                  {(
                    [
                      { id: 'all', label: 'همه نوع' },
                      { id: 'paid_ad', label: 'تبلیغ پولی' },
                      { id: 'exchange', label: 'تبادل' },
                    ] as Array<{ id: KindFilter; label: string }>
                  ).map((k) => (
                    <button
                      key={k.id}
                      type="button"
                      onClick={() => {
                        triggerEitaaHaptic('selection');
                        setKindFilter(k.id);
                      }}
                      className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        kindFilter === k.id
                          ? 'bg-white dark:bg-slate-800 text-orange-600 dark:text-orange-400 shadow-xs font-semibold'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      {k.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Bookings List */}
              {filteredBookings.length === 0 ? (
                <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-10 text-center">
                  <CalendarClock className="h-10 w-10 text-slate-300 dark:text-slate-600 mx-auto" />
                  <h2 className="mt-3 text-base font-bold text-slate-900 dark:text-slate-100">
                    نوبتی با این فیلتر پیدا نشد
                  </h2>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    فیلترها را تغییر دهید یا یک نوبت تبلیغ یا تبادل جدید ثبت کنید.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingBooking(null);
                      setBookingModalOpen(true);
                    }}
                    className="mt-4 min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-orange-600 hover:bg-orange-700 px-5 py-2 text-sm font-semibold text-white transition-colors"
                  >
                    <Plus className="h-4 w-4" />
                    <span>ثبت اولین نوبت</span>
                  </button>
                </div>
              ) : (
                <div data-testid="bookings-list" className="space-y-3">
                  {filteredBookings.map((booking) => {
                    const ownChannel = channelMap.get(booking.ownChannelId);
                    const dueRemoval = isDueForRemoval(booking, nowMs);
                    const endingSoon = isEndingSoon(booking, nowMs, 30);
                    const endAt = computeEndAt(booking.startAt, booking.durationHours);
                    const conflicts = findBookingConflicts(bookings, booking);

                    return (
                      <article
                        key={booking.id}
                        className={`rounded-2xl border p-4 lg:p-5 transition-colors ${
                          dueRemoval
                            ? 'bg-amber-50/50 dark:bg-amber-950/20 border-amber-300 dark:border-amber-800'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                          {/* Primary Info */}
                          <div className="space-y-2 min-w-0">
                            {/* Quiet 1-line kicker metadata (NO PILLS!) */}
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                              <span className="inline-flex items-center gap-1 font-semibold text-slate-700 dark:text-slate-200">
                                {booking.kind === 'paid_ad' ? (
                                  <Megaphone className="h-3.5 w-3.5 text-orange-600 dark:text-orange-400" />
                                ) : (
                                  <Repeat className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                                )}
                                {booking.kind === 'paid_ad'
                                  ? 'تبلیغ پولی'
                                  : booking.exchangeMode
                                  ? EXCHANGE_MODE_LABELS[booking.exchangeMode]
                                  : 'تبادل'}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>
                                میزبان: {ownChannel ? ownChannel.title : 'نامشخص'}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span
                                className={`inline-flex items-center gap-1 font-semibold ${
                                  dueRemoval
                                    ? 'text-amber-700 dark:text-amber-400'
                                    : booking.status === 'live'
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : booking.status === 'completed'
                                    ? 'text-slate-600 dark:text-slate-300'
                                    : booking.status === 'cancelled'
                                    ? 'text-red-600 dark:text-red-400'
                                    : 'text-sky-700 dark:text-sky-400'
                                }`}
                              >
                                {dueRemoval ? (
                                  <>
                                    <AlertTriangle className="h-3.5 w-3.5" />
                                    نیاز به حذف
                                  </>
                                ) : booking.status === 'live' ? (
                                  <>
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    منتشر شده
                                  </>
                                ) : booking.status === 'cancelled' ? (
                                  <>
                                    <XCircle className="h-3.5 w-3.5" />
                                    لغو شده
                                  </>
                                ) : (
                                  <>
                                    <Clock className="h-3.5 w-3.5" />
                                    {BOOKING_STATUS_LABELS[booking.status]}
                                  </>
                                )}
                              </span>
                              {conflicts.length > 0 && booking.status !== 'cancelled' && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-semibold text-red-600 dark:text-red-400">
                                    تداخل زمانی
                                  </span>
                                </>
                              )}
                            </div>

                            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                              {booking.bannerTitle}
                            </h3>

                            {/* Partner, timings, views, price — inline prose flow prevents dangling dots */}
                            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300 tabular-nums">
                              <span>
                                طرف مقابل: <strong>{booking.partnerTitle}</strong>{' '}
                                <button
                                  type="button"
                                  onClick={() => openInEitaa(buildEitaaUrl(booking.partnerUsername))}
                                  className="font-mono text-orange-600 dark:text-orange-400 hover:underline"
                                  dir="ltr"
                                >
                                  {booking.partnerUsername}
                                </button>
                              </span>
                              {' · '}
                              <span>انتشار: {formatPersianDateTime(booking.startAt)}</span>
                              {' · '}
                              <span>
                                حذف: {formatPersianDateTime(endAt.toISOString())} (
                                {formatPersianNumber(booking.durationHours)} ساعت)
                              </span>
                              {booking.status === 'live' && (
                                <>
                                  {' · '}
                                  <span
                                    className={
                                      dueRemoval || endingSoon
                                        ? 'font-semibold text-amber-700 dark:text-amber-400'
                                        : 'text-slate-500 dark:text-slate-400'
                                    }
                                  >
                                    {formatRemainingTime(booking, nowMs)}
                                  </span>
                                </>
                              )}
                              {booking.kind === 'paid_ad' && (
                                <>
                                  {' · '}
                                  <span
                                    className={
                                      booking.paymentStatus === 'paid'
                                        ? 'font-semibold text-emerald-700 dark:text-emerald-400'
                                        : 'font-semibold text-red-600 dark:text-red-400'
                                    }
                                  >
                                    {formatToman(booking.priceToman)} (
                                    {PAYMENT_STATUS_LABELS[booking.paymentStatus]})
                                  </span>
                                </>
                              )}
                              {booking.actualViews !== undefined && (
                                <>
                                  {' · '}
                                  <span>
                                    بازدید: {formatPersianNumber(booking.actualViews)}
                                    {booking.targetViews
                                      ? ` از ${formatPersianNumber(booking.targetViews)}`
                                      : ''}
                                  </span>
                                </>
                              )}
                            </p>

                            {booking.notes && (
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                {booking.notes}
                              </p>
                            )}
                          </div>

                          {/* Action Buttons */}
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {booking.status === 'scheduled' && (
                              <button
                                type="button"
                                onClick={() => handleUpdateBookingStatus(booking, 'live')}
                                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors whitespace-nowrap"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                <span>انتشار پست</span>
                              </button>
                            )}

                            {booking.status === 'live' && (
                              <button
                                type="button"
                                onClick={() => handleUpdateBookingStatus(booking, 'completed')}
                                className={`min-h-[40px] inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold text-white transition-colors whitespace-nowrap ${
                                  dueRemoval
                                    ? 'bg-amber-600 hover:bg-amber-700'
                                    : 'bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600'
                                }`}
                              >
                                <Check className="h-3.5 w-3.5" />
                                <span>ثبت حذف و تکمیل</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => handleCopyBookingReceipt(booking)}
                              aria-label={`کپی پیام هماهنگی ${booking.bannerTitle}`}
                              title="کپی پیام هماهنگی"
                              className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                            >
                              <Copy className="h-4 w-4" />
                            </button>

                            {booking.postLink && (
                              <button
                                type="button"
                                onClick={() => openInEitaa(booking.postLink!)}
                                aria-label={`باز کردن پست ${booking.bannerTitle} در ایتا`}
                                title="باز کردن در ایتا"
                                className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                              >
                                <ExternalLink className="h-4 w-4" />
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => {
                                setEditingBooking(booking);
                                setBookingModalOpen(true);
                              }}
                              aria-label={`ویرایش نوبت ${booking.bannerTitle}`}
                              title="ویرایش"
                              className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>

                            <button
                              type="button"
                              onClick={() => handleDeleteBooking(booking)}
                              aria-label={`حذف نوبت ${booking.bannerTitle}`}
                              title="حذف"
                              className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </motion.section>
          ) : activeTab === 'channels' ? (
            <motion.section
              key="channels"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16 }}
              className="space-y-4"
            >
              {/* Ownership Filter */}
              <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-fit">
                {(
                  [
                    { id: 'all', label: `همه کانال‌ها (${formatPersianNumber(channels.length)})` },
                    {
                      id: 'own',
                      label: `کانال‌های من (${formatPersianNumber(metrics.ownChannelsCount)})`,
                    },
                    {
                      id: 'partner',
                      label: `کانال‌های همکار (${formatPersianNumber(metrics.partnerChannelsCount)})`,
                    },
                  ] as Array<{ id: 'all' | 'own' | 'partner'; label: string }>
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      triggerEitaaHaptic('selection');
                      setChannelOwnershipFilter(item.id);
                    }}
                    className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      channelOwnershipFilter === item.id
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs font-semibold'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {filteredChannels.length === 0 ? (
                <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-10 text-center">
                  <Users className="h-10 w-10 text-slate-300 dark:text-slate-600 mx-auto" />
                  <h2 className="mt-3 text-base font-bold text-slate-900 dark:text-slate-100">
                    کانالی یافت نشد
                  </h2>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    برای شروع، کانال‌های خودتان یا کانال‌های همکار را ثبت کنید.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingChannel(null);
                      setChannelModalOpen(true);
                    }}
                    className="mt-4 min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-orange-600 hover:bg-orange-700 px-5 py-2 text-sm font-semibold text-white transition-colors"
                  >
                    <Plus className="h-4 w-4" />
                    <span>افزودن کانال</span>
                  </button>
                </div>
              ) : (
                <div
                  data-testid="channels-grid"
                  className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
                >
                  {filteredChannels.map((ch) => {
                    const rate = computeEngagementRate(ch.avgViews24h, ch.members);
                    return (
                      <article
                        key={ch.id}
                        className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between gap-4"
                      >
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                            <span
                              className={`font-semibold ${
                                ch.ownership === 'own'
                                  ? 'text-orange-600 dark:text-orange-400'
                                  : 'text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {ch.ownership === 'own' ? 'کانال میزبان' : 'کانال همکار'}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{ch.category}</span>
                            <span className="mr-auto tabular-nums">
                              امتیاز {formatPersianNumber(ch.trustScore)}/۵
                            </span>
                          </div>

                          <div>
                            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                              {ch.title}
                            </h3>
                            <button
                              type="button"
                              onClick={() => openInEitaa(buildEitaaUrl(ch.username))}
                              className="mt-0.5 inline-flex items-center gap-1 text-xs font-mono text-orange-600 dark:text-orange-400 hover:underline"
                              dir="ltr"
                            >
                              <span>{ch.username}</span>
                              <ExternalLink className="h-3 w-3" />
                            </button>
                          </div>

                          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs tabular-nums">
                            <div>
                              <p className="text-slate-500 dark:text-slate-400">اعضا</p>
                              <p className="mt-0.5 font-bold text-slate-900 dark:text-slate-100">
                                {formatPersianNumber(ch.members)}
                              </p>
                            </div>
                            <div>
                              <p className="text-slate-500 dark:text-slate-400">بازدید ۲۴س</p>
                              <p className="mt-0.5 font-bold text-slate-900 dark:text-slate-100">
                                {formatPersianNumber(ch.avgViews24h)}
                              </p>
                            </div>
                            <div>
                              <p className="text-slate-500 dark:text-slate-400">نرخ تعامل</p>
                              <p className="mt-0.5 font-bold text-emerald-700 dark:text-emerald-400">
                                {formatPersianNumber(rate)}٪
                              </p>
                            </div>
                          </div>

                          {ch.notes && (
                            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                              {ch.notes}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                          {ch.adminUsername ? (
                            <button
                              type="button"
                              onClick={() => openInEitaa(buildEitaaUrl(ch.adminUsername!))}
                              className="text-xs font-mono text-slate-600 dark:text-slate-300 hover:text-orange-600 dark:hover:text-orange-400 truncate"
                              dir="ltr"
                            >
                              ادمین: {ch.adminUsername}
                            </button>
                          ) : (
                            <span className="text-xs text-slate-400">بدون آیدی ادمین</span>
                          )}

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingChannel(ch);
                                setChannelModalOpen(true);
                              }}
                              aria-label={`ویرایش کانال ${ch.title}`}
                              className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteChannel(ch)}
                              aria-label={`حذف کانال ${ch.title}`}
                              className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </motion.section>
          ) : activeTab === 'list-builder' ? (
            <motion.section
              key="list-builder"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16 }}
            >
              <ExchangeListBuilder channels={channels} onNotify={showToast} />
            </motion.section>
          ) : (
            <motion.section
              key="analytics"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16 }}
            >
              <AnalyticsView bookings={bookings} channels={channels} />
            </motion.section>
          )}
        </AnimatePresence>
      </main>

      {/* Mobile Fixed Bottom Thumb-Zone Tab Bar (64px height; total sticky = 116px < 15% of 844px) */}
      <nav
        aria-label="منوی پایین موبایل"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-4 items-center"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavChange(item.id)}
              className={`h-full flex flex-col items-center justify-center gap-1 transition-colors ${
                active
                  ? 'text-orange-600 dark:text-orange-400 font-semibold'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span className="text-[11px] whitespace-nowrap">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Toast Notification */}
      <AnimatePresence>
        {toastMsg && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: 0.15 }}
            role="status"
            aria-live="polite"
            className="fixed bottom-20 md:bottom-6 left-4 right-4 sm:left-auto sm:right-6 z-50 sm:max-w-sm rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 px-4 py-3 text-xs font-medium shadow-lg flex items-center justify-between gap-3"
          >
            <span>{toastMsg}</span>
            <button
              type="button"
              onClick={() => setToastMsg(null)}
              className="text-slate-300 dark:text-slate-600 hover:text-white dark:hover:text-slate-900 shrink-0"
              aria-label="بستن اعلان"
            >
              بستن
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modals */}
      {bookingModalOpen && (
        <BookingModal
          key={editingBooking?.id || 'new-booking'}
          open={bookingModalOpen}
          editingBooking={editingBooking}
          channels={channels}
          existingBookings={bookings}
          onSave={handleSaveBooking}
          onClose={() => {
            setBookingModalOpen(false);
            setEditingBooking(null);
          }}
        />
      )}

      {channelModalOpen && (
        <ChannelModal
          key={editingChannel?.id || 'new-channel'}
          open={channelModalOpen}
          editingChannel={editingChannel}
          onSave={handleSaveChannel}
          onClose={() => {
            setChannelModalOpen(false);
            setEditingChannel(null);
          }}
        />
      )}

      <SettingsSheet
        open={settingsOpen}
        isDark={isDark}
        eitaaEnv={eitaaEnv}
        serverAuth={serverAuth}
        onToggleTheme={handleToggleTheme}
        onExportBackup={handleExportBackup}
        onImportBackup={handleImportBackup}
        onResetDemo={handleResetDemo}
        onClose={() => setSettingsOpen(false)}
      />

      {confirmState && (
        <ConfirmDialog
          open={confirmState.open}
          title={confirmState.title}
          message={confirmState.message}
          confirmLabel={confirmState.confirmLabel}
          destructive={confirmState.destructive}
          onConfirm={confirmState.onConfirm}
          onCancel={() => setConfirmState(null)}
        />
      )}
    </div>
  );
}
