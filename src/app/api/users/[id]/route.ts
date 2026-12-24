import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '@/lib/server/db';
import { HttpError, handle, requireUser } from '@/lib/server/auth';
import { audit } from '@/lib/server/audit';
import { intParam, jsonBody } from '@/lib/server/params';
import { passwordSchema } from '@/lib/loginId';

export const runtime = 'nodejs';

const updateSchema = z.object({
  name: z.string().trim().min(1).optional(),
  role: z.enum(['admin', 'editor', 'viewer']).optional(),
  disabled: z.boolean().optional(),
  password: passwordSchema.optional(),
});

export const PUT = handle(async (req: Request, { params }: { params: { id: string } }) => {
  const admin = await requireUser(['admin']);
  const id = intParam(params.id);
  const parsed = updateSchema.safeParse(await jsonBody(req));
  if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? '入力内容に誤りがあります');
  const { password, ...rest } = parsed.data;
  if (id === admin.uid && (rest.role && rest.role !== 'admin' || rest.disabled)) {
    throw new HttpError(400, '自分自身の管理者権限は外せません');
  }
  await prisma.user.update({
    where: { id },
    data: { ...rest, ...(password ? { passwordHash: await bcrypt.hash(password, 10) } : {}) },
  });
  await audit(admin.uid, 'user_update', `user:${id}`, { ...rest, passwordChanged: !!password });
  return NextResponse.json({ ok: true });
});
