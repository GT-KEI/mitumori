import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { prisma } from './db';
import { SESSION_COOKIE, verifySession, type Role, type SessionPayload } from '../session';

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public extra?: Record<string, unknown>,
  ) {
    super(message);
  }
}

/** ログイン中の利用者。DBで無効化・役割変更を毎回確認する */
export async function requireUser(roles?: Role[]): Promise<SessionPayload> {
  const s = await verifySession(cookies().get(SESSION_COOKIE)?.value);
  if (!s) throw new HttpError(401, 'ログインが必要です');
  const u = await prisma.user.findUnique({ where: { id: s.uid } });
  if (!u || u.disabled) throw new HttpError(401, 'ログインが必要です');
  const current: SessionPayload = { uid: u.id, role: u.role as Role, name: u.name };
  if (roles && !roles.includes(current.role)) throw new HttpError(403, '権限がありません');
  return current;
}

/** 社内情報（掛率・NET・利益・帳票C・原価）を見られるか */
export const canSeeInternal = (role: Role) => role === 'admin' || role === 'editor';
export const canEdit = canSeeInternal;

/** ルートハンドラ共通のエラー処理 */
export function handle<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (e) {
      if (e instanceof HttpError) {
        return NextResponse.json({ error: e.message, ...e.extra }, { status: e.status });
      }
      console.error(e);
      return NextResponse.json({ error: 'サーバーエラーが発生しました' }, { status: 500 });
    }
  };
}
