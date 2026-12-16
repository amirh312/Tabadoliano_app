'use client';

export interface EitaaWebAppUser {
  id: number;
  is_bot?: boolean;
  first_name: string;
  last_name?: string;
  username?: string;
  language_code?: string;
  photo_url?: string;
}

export interface EitaaThemeParams {
  bg_color?: string;
  text_color?: string;
  hint_color?: string;
  link_color?: string;
  button_color?: string;
  button_text_color?: string;
  secondary_bg_color?: string;
  header_bg_color?: string;
  bottom_bar_bg_color?: string;
  accent_text_color?: string;
  section_bg_color?: string;
  section_header_text_color?: string;
  section_separator_color?: string;
  subtitle_text_color?: string;
  destructive_text_color?: string;
}

export interface EitaaBackButton {
  isVisible: boolean;
  onClick: (cb: () => void) => EitaaBackButton;
  offClick: (cb: () => void) => EitaaBackButton;
  show: () => EitaaBackButton;
  hide: () => EitaaBackButton;
}

export interface EitaaSettingsButton {
  isVisible: boolean;
  onClick: (cb: () => void) => EitaaSettingsButton;
  offClick: (cb: () => void) => EitaaSettingsButton;
  show: () => EitaaSettingsButton;
  hide: () => EitaaSettingsButton;
}

export interface EitaaBottomButton {
  type: 'main' | 'secondary';
  text: string;
  color: string;
  textColor: string;
  isVisible: boolean;
  isActive: boolean;
  hasShineEffect: boolean;
  isProgressVisible: boolean;
  position?: 'left' | 'right' | 'top' | 'bottom';
  setText: (text: string) => EitaaBottomButton;
  onClick: (cb: () => void) => EitaaBottomButton;
  offClick: (cb: () => void) => EitaaBottomButton;
  show: () => EitaaBottomButton;
  hide: () => EitaaBottomButton;
  enable: () => EitaaBottomButton;
  disable: () => EitaaBottomButton;
  showProgress: (leaveActive?: boolean) => EitaaBottomButton;
  hideProgress: () => EitaaBottomButton;
  setParams: (params: Record<string, unknown>) => EitaaBottomButton;
}

export interface EitaaHapticFeedback {
  impactOccurred: (style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft') => EitaaHapticFeedback;
  notificationOccurred: (type: 'error' | 'success' | 'warning') => EitaaHapticFeedback;
  selectionChanged: () => EitaaHapticFeedback;
}

export interface EitaaWebApp {
  initData: string;
  initDataUnsafe: {
    query_id?: string;
    user?: EitaaWebAppUser;
    auth_date?: number;
    hash?: string;
    start_param?: string;
  };
  version: string;
  platform: string;
  colorScheme: 'light' | 'dark';
  themeParams: EitaaThemeParams;
  isActive: boolean;
  isExpanded: boolean;
  viewportHeight: number;
  viewportStableHeight: number;
  headerColor: string;
  backgroundColor: string;
  bottomBarColor: string;
  isClosingConfirmationEnabled: boolean;
  isVerticalSwipesEnabled: boolean;
  BackButton: EitaaBackButton;
  MainButton: EitaaBottomButton;
  SecondaryButton: EitaaBottomButton;
  SettingsButton: EitaaSettingsButton;
  HapticFeedback: EitaaHapticFeedback;
  isVersionAtLeast: (version: string) => boolean;
  setHeaderColor: (color: string) => void;
  setBackgroundColor: (color: string) => void;
  setBottomBarColor: (color: string) => void;
  enableClosingConfirmation: () => void;
  disableClosingConfirmation: () => void;
  enableVerticalSwipes: () => void;
  disableVerticalSwipes: () => void;
  onEvent: (eventType: string, eventHandler: (...args: unknown[]) => void) => void;
  offEvent: (eventType: string, eventHandler: (...args: unknown[]) => void) => void;
  openLink: (url: string, options?: { try_instant_view?: boolean }) => void;
  openEitaaLink: (url: string) => void;
  showPopup: (
    params: {
      title?: string;
      message: string;
      buttons?: Array<{ id?: string; type?: 'default' | 'ok' | 'close' | 'cancel' | 'destructive'; text?: string }>;
    },
    callback?: (buttonId: string) => void
  ) => void;
  showAlert: (message: string, callback?: () => void) => void;
  showConfirm: (message: string, callback?: (confirmed: boolean) => void) => void;
  ready: () => void;
  expand: () => void;
  close: () => void;
}

declare global {
  interface Window {
    Eitaa?: {
      WebApp?: EitaaWebApp;
      WebView?: {
        isIframe?: boolean;
        initParams?: Record<string, string>;
      };
    };
  }
}

export interface EitaaEnvironmentInfo {
  sdkLoaded: boolean;
  inEitaaRuntime: boolean;
  version: string;
  platform: string;
  colorScheme: 'light' | 'dark';
  hasInitData: boolean;
  unsafeUser?: EitaaWebAppUser;
}

export function getEitaaWebApp(): EitaaWebApp | null {
  if (typeof window === 'undefined') return null;
  return window.Eitaa?.WebApp ?? null;
}

export function getEitaaEnvironment(): EitaaEnvironmentInfo {
  const wa = getEitaaWebApp();
  if (!wa) {
    return {
      sdkLoaded: false,
      inEitaaRuntime: false,
      version: '0.0',
      platform: 'browser',
      colorScheme: 'light',
      hasInitData: false,
    };
  }

  const hasNativeBridge =
    Boolean(wa.initData && wa.initData.length > 0) ||
    (wa.version !== '0.0' && wa.platform !== 'unknown') ||
    Boolean(window.Eitaa?.WebView?.isIframe);

  return {
    sdkLoaded: true,
    inEitaaRuntime: hasNativeBridge,
    version: wa.version || '0.0',
    platform: wa.platform || 'browser',
    colorScheme: wa.colorScheme === 'dark' ? 'dark' : 'light',
    hasInitData: Boolean(wa.initData && wa.initData.length > 0),
    unsafeUser: wa.initDataUnsafe?.user,
  };
}

export function initEitaaMiniApp(): EitaaEnvironmentInfo {
  const wa = getEitaaWebApp();
  const env = getEitaaEnvironment();
  if (wa) {
    try {
      wa.ready();
      wa.expand();
      if (env.inEitaaRuntime && wa.isVersionAtLeast('1.0')) {
        wa.SettingsButton?.show();
      }
    } catch {
      // Safe fallback when previewed outside Eitaa host
    }
  }
  return env;
}

export function triggerEitaaHaptic(
  kind: 'selection' | 'light' | 'medium' | 'success' | 'warning' | 'error'
): void {
  const wa = getEitaaWebApp();
  const env = getEitaaEnvironment();
  if (!wa?.HapticFeedback || !env.inEitaaRuntime) return;
  try {
    if (kind === 'selection') {
      wa.HapticFeedback.selectionChanged();
    } else if (kind === 'light' || kind === 'medium') {
      wa.HapticFeedback.impactOccurred(kind);
    } else {
      wa.HapticFeedback.notificationOccurred(kind);
    }
  } catch {
    // Ignore on unsupported platforms
  }
}

export function openInEitaa(url: string): void {
  const wa = getEitaaWebApp();
  const env = getEitaaEnvironment();
  if (wa && env.inEitaaRuntime) {
    try {
      wa.openEitaaLink(url);
      return;
    } catch {
      // fallback below
    }
  }
  if (typeof window !== 'undefined') {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}

export function syncEitaaChromeColors(isDark: boolean): void {
  const wa = getEitaaWebApp();
  const env = getEitaaEnvironment();
  if (!wa || !env.inEitaaRuntime) return;
  try {
    const headerHex = isDark ? '#0f172a' : '#ffffff';
    const bgHex = isDark ? '#020617' : '#f8fafc';
    wa.setHeaderColor(headerHex);
    wa.setBackgroundColor(bgHex);
    wa.setBottomBarColor(headerHex);
  } catch {
    // Ignore if older client version
  }
}
