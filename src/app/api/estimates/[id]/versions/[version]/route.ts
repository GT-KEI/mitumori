import { NextResponse } from 'next/server';
import { canSeeInternal, handle, requireUser } from '@/lib/server/auth';
import { intParam } from '@/lib/server/params';
import { getVersion } from '@/lib/estimate/service';
import { redactInput, redactResult } from '@/lib/estimate/view';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** 過去版の閲覧 */
export const GET = handle(async (_req: Request, { params }: { params: { id: string; version: string } }) => {
  const user = await requireUser();
  const snap = await getVersion(intParam(params.id), intParam(params.version, 'version'));
  if (canSeeInternal(user.role)) return NextResponse.json({ ...snap, internal: true });
  return NextResponse.json({ input: redactInput(snap.input), master: null, result: redactResult(snap.result), internal: false });
});
