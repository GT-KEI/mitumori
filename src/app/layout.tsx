import './globals.css';
import type { ReactNode } from 'react';
import { Header } from '@/components/Header';

export const metadata = { title: '山形営業所 見積管理' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ja">
      <body>
        <Header />
        {children}
      </body>
    </html>
  );
}
