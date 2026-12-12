import { NextResponse } from 'next/server';
import { HttpError, handle, requireUser } from '@/lib/server/auth';
import { audit } from '@/lib/server/audit';
import { intParam, jsonBody } from '@/lib/server/params';
import { restoreVersion } from '@/lib/estimate/service';

export const runtime = 'nodejs';

/** 過去版を新しい版として保存し直す */
export const POST = handle(async (req: Request, { params }: { params: { id: string; version: string } }) => {
  const user = await requireUser(['admin', 'editor']);
  const id = intParam(params.id);
  const v = intParam(params.version, 'version');
  const body = await jsonBody<{ currentVersion: number }>(req);
  if (!Number.isInteger(body.currentVersion)) throw new HttpError(400, 'currentVersion が必要です');
  const r = await restoreVersion(id, v, user, body.currentVersion);
  await audit(user.uid, 'restore', `estimate:${id}`, { from: v, version: r.version });
  return NextResponse.json({ version: r.version });
});
