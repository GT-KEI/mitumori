'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useMe } from '@/lib/client/useMe';

const ROLE_NAMES = { admin: '管理者', editor: '担当者', viewer: '閲覧者' } as const;

export function Header() {
  const path = usePathname();
  const me = useMe();
  if (path === '/login') return null;
  const logout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    window.location.href = '/login';
  };
  return (
    <header className="header">
      <Link href="/estimates" className="brand">
        ウルトラコラム工法 見積システム
      </Link>
      <Link href="/estimates">見積一覧</Link>
      {me && me.role !== 'viewer' && <Link href="/masters">マスタ管理</Link>}
      {me?.role === 'admin' && <Link href="/users">利用者管理</Link>}
      <span className="spacer" />
      {me && (
        <span>
          {me.name}（{ROLE_NAMES[me.role]}）
        </span>
      )}
      <button onClick={logout}>ログアウト</button>
    </header>
  );
}
