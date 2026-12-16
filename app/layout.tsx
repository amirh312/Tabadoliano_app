import type { Metadata } from 'next';
import Script from 'next/script';
import { Vazirmatn, IBM_Plex_Mono } from 'next/font/google';
import './globals.css';

const vazirmatn = Vazirmatn({
  subsets: ['arabic', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-vazir',
  display: 'swap',
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'مدیریت تبلیغ و تبادل ایتا',
  description:
    'برنامک ایتا برای ساماندهی تبلیغات، نوبت‌دهی تبادل شبانه و لیستی و پیگیری کانال‌ها ویژه ادمین‌ها',
  openGraph: {
    title: 'مدیریت تبلیغ و تبادل ایتا',
    description:
      'برنامک ایتا برای ساماندهی تبلیغات، نوبت‌دهی تبادل شبانه و لیستی و پیگیری کانال‌ها ویژه ادمین‌ها',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'مدیریت تبلیغ و تبادل ایتا',
    description:
      'برنامک ایتا برای ساماندهی تبلیغات، نوبت‌دهی تبادل شبانه و لیستی و پیگیری کانال‌ها ویژه ادمین‌ها',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="fa"
      dir="rtl"
      className={`${vazirmatn.variable} ${ibmPlexMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <Script
          src="https://developer.eitaa.com/eitaa-web-app.js"
          strategy="beforeInteractive"
        />
      </head>
      <body className="min-h-screen antialiased selection:bg-orange-500/20" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
