import { NextResponse } from 'next/server';
import { canSeeInternal, handle, requireUser } from '@/lib/server/auth';
import { intParam } from '@/lib/server/params';
import { listVersions } from '@/lib/estimate/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = handle(async (_req: Request, { params }: { params: { id: string } }) => {
  const user = await requireUser();
  const versions = await listVersions(intParam(params.id));
  return NextResponse.json({ versions, canRestore: canSeeInternal(user.role) });
});
