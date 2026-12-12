// セッショントークン（middleware＝Edge でも使うので jose のみに依存）
import { SignJWT, jwtVerify } from 'jose';

export const SESSION_COOKIE = 'uc_session';
/** 30分操作がなければ自動ログアウト（操作のたびに middleware が延長する） */
export const SESSION_TTL_SEC = 30 * 60;

export type Role = 'admin' | 'editor' | 'viewer';
export interface SessionPayload {
  uid: number;
  role: Role;
  name: string;
}

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error('SESSION_SECRET を32文字以上で設定してください');
  return new TextEncoder().encode(s);
}

export async function signSession(p: SessionPayload): Promise<string> {
  return new SignJWT({ ...p })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SEC}s`)
    .sign(secret());
}

export async function verifySession(token: string | undefined): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    return { uid: Number(payload.uid), role: payload.role as Role, name: String(payload.name) };
  } catch {
    return null;
  }
}

export const cookieOptions = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
  path: '/',
  maxAge: SESSION_TTL_SEC,
};
