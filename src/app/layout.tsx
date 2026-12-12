import './globals.css';
import type { ReactNode } from 'react';
import { Header } from '@/components/Header';

export const metadata = { title: 'ウルトラコラム工法 見積システム' };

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
