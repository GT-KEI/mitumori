import { NextResponse } from 'next/server';
import { handle, requireUser } from '@/lib/server/auth';
import { audit } from '@/lib/server/audit';
import { intParam } from '@/lib/server/params';
import { copyEstimate } from '@/lib/estimate/service';

export const runtime = 'nodejs';

export const POST = handle(async (_req: Request, { params }: { params: { id: string } }) => {
  const user = await requireUser(['admin', 'editor']);
  const src = intParam(params.id);
  const id = await copyEstimate(src, user);
  await audit(user.uid, 'copy', `estimate:${id}`, { from: src });
  return NextResponse.json({ id }, { status: 201 });
});
