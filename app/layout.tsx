import type { Metadata } from 'next';
import { Fraunces, JetBrains_Mono, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import { ThemeProvider } from '@/components/ThemeProvider';
import { ToastProvider } from '@/components/ToastProvider';
import { FirebaseProvider } from '@/components/FirebaseProvider';
import { FirebaseErrorBoundary } from '@/components/FirebaseErrorBoundary';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-jakarta',
});

const fraunces = Fraunces({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  style: ['normal', 'italic'],
  variable: '--font-fraunces',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-jetbrains',
});

export const metadata: Metadata = {
  title: 'TripSplit — Collaborative Group Trip Planner & Expense Settlement',
  description:
    'Plan multi-stop routes with travel modes, handle mid-trip joiners and leavers fairly, track shared expenses in real time, and settle with minimum transactions.',
  openGraph: {
    title: 'TripSplit — Collaborative Group Trip Planner & Expense Settlement',
    description:
      'Plan multi-stop routes with travel modes, handle mid-trip joiners and leavers fairly, track shared expenses in real time, and settle with minimum transactions.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'TripSplit — Collaborative Group Trip Planner & Expense Settlement',
    description:
      'Collaborative multi-stop trip planner and smart expense settlement.',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${plusJakarta.variable} ${fraunces.variable} ${jetbrainsMono.variable}`}
    >
      <body
        suppressHydrationWarning
        className="min-h-screen bg-[#F6F5F0] text-[#1A241E] dark:bg-[#0D1510] dark:text-[#EDF2EE] transition-colors duration-200"
      >
        <ThemeProvider>
          <ToastProvider>
            <FirebaseErrorBoundary>
              <FirebaseProvider>{children}</FirebaseProvider>
            </FirebaseErrorBoundary>
          </ToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
