import '@fontsource-variable/hanken-grotesk/wght.css';
import '@fontsource/saira-semi-condensed/800.css';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { THEME_SCRIPT } from '@/components/client/theme-script';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'QuizGC: live quiz for teams', template: '%s | QuizGC' },
  description: 'A live, typed-answer quiz for your team. No sign-up, no multiple choice, no copying.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  // Keeps the question visible above the on-screen keyboard.
  interactiveWidget: 'resizes-content',
  themeColor: '#070e10',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-dvh antialiased">{children}</body>
    </html>
  );
}
