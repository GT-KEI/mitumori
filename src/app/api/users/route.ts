import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '@/lib/server/db';
import { HttpError, handle, requireUser } from '@/lib/server/auth';
import { audit } from '@/lib/server/audit';
import { jsonBody } from '@/lib/server/params';
import { loginIdSchema, passwordSchema } from '@/lib/loginId';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = handle(async () => {
  await requireUser(['admin']);
  const users = await prisma.user.findMany({
    orderBy: { id: 'asc' },
    select: { id: true, name: true, email: true, role: true, disabled: true },
  });
  return NextResponse.json({ users });
});

const createSchema = z.object({
  name: z.string().trim().min(1),
  email: loginIdSchema,
  role: z.enum(['admin', 'editor', 'viewer']),
  password: passwordSchema,
});

export const POST = handle(async (req: Request) => {
  const admin = await requireUser(['admin']);
  const parsed = createSchema.safeParse(await jsonBody(req));
  if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? '入力内容に誤りがあります');
  const { password, ...rest } = parsed.data;
  if (await prisma.user.findUnique({ where: { email: rest.email } })) throw new HttpError(400, 'このログインIDは登録済みです');
  const u = await prisma.user.create({ data: { ...rest, passwordHash: await bcrypt.hash(password, 10) } });
  await audit(admin.uid, 'user_create', `user:${u.id}`, { email: u.email, role: u.role });
  return NextResponse.json({ id: u.id }, { status: 201 });
});
