import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/server/db';
import { HttpError, handle } from '@/lib/server/auth';
import { audit } from '@/lib/server/audit';
import { SESSION_COOKIE, cookieOptions, signSession, type Role } from '@/lib/session';

export const runtime = 'nodejs';

export const POST = handle(async (req: Request) => {
  const body = (await req.json().catch(() => ({}))) as { email?: string; password?: string };
  const email = String(body.email ?? '').trim().toLowerCase();
  const password = String(body.password ?? '');
  const user = email ? await prisma.user.findUnique({ where: { email } }) : null;
  const ok = user && !user.disabled && (await bcrypt.compare(password, user.passwordHash));
  if (!ok || !user) {
    await audit(null, 'login_failed', `email:${email}`);
    throw new HttpError(401, 'メールアドレスまたはパスワードが違います');
  }
  const token = await signSession({ uid: user.id, role: user.role as Role, name: user.name });
  await audit(user.id, 'login', `user:${user.id}`);
  const res = NextResponse.json({ ok: true, user: { id: user.id, name: user.name, role: user.role } });
  res.cookies.set(SESSION_COOKIE, token, cookieOptions);
  return res;
});
