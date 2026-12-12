import { NextResponse } from 'next/server';
import { HttpError, canSeeInternal, handle, requireUser } from '@/lib/server/auth';
import { audit } from '@/lib/server/audit';
import { jsonBody } from '@/lib/server/params';
import { getMaster, isMasterType, saveMaster } from '@/lib/server/masters';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: { type: string } };

function typeOf(params: Ctx['params']) {
  if (!isMasterType(params.type)) throw new HttpError(404, 'マスタの種類が不正です');
  return params.type;
}

/** マスタ参照（?date= の時点で有効なセット）。単価は社内情報なので viewer は不可 */
export const GET = handle(async (req: Request, { params }: Ctx) => {
  const user = await requireUser();
  const t = typeOf(params);
  if (!canSeeInternal(user.role) && t !== 'condition-template' && t !== 'company') throw new HttpError(403, '権限がありません');
  const date = new URL(req.url).searchParams.get('date') ?? undefined;
  return NextResponse.json(await getMaster(t, date));
});

/** マスタ更新（admin のみ）。適用開始日ごとに全件を登録する */
export const PUT = handle(async (req: Request, { params }: Ctx) => {
  const user = await requireUser(['admin']);
  const t = typeOf(params);
  const body = await jsonBody<{ validFrom: string; items: unknown }>(req);
  await saveMaster(t, body.validFrom, body.items);
  await audit(user.uid, 'master', `master:${t}`, { validFrom: body.validFrom, items: body.items as never });
  return NextResponse.json({ ok: true });
});
