import { NextResponse } from 'next/server';
import { HttpError, canSeeInternal, handle, requireUser } from '@/lib/server/auth';
import { audit } from '@/lib/server/audit';
import { jsonBody } from '@/lib/server/params';
import { isFormat } from '@/lib/calc/defaults';
import { getMaster, isMasterType, saveMaster } from '@/lib/server/masters';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: { type: string } };

function typeOf(params: Ctx['params']) {
  if (!isMasterType(params.type)) throw new HttpError(404, 'マスタの種類が不正です');
  return params.type;
}

/** 見積条件文は METHOD_1（見積の形式 standard / manual）ごと。省略時は standard */
function formatOf(v: unknown) {
  if (v === null || v === undefined || v === '') return 'standard' as const;
  if (!isFormat(v)) throw new HttpError(400, '見積の形式が不正です');
  return v;
}

/** マスタ参照（?date= の時点で有効なセット）。単価は社内情報なので viewer は不可 */
export const GET = handle(async (req: Request, { params }: Ctx) => {
  const user = await requireUser();
  const t = typeOf(params);
  if (!canSeeInternal(user.role) && t !== 'condition-template' && t !== 'company') throw new HttpError(403, '権限がありません');
  const sp = new URL(req.url).searchParams;
  return NextResponse.json(await getMaster(t, sp.get('date') ?? undefined, formatOf(sp.get('format'))));
});

/** マスタ更新（admin のみ）。適用開始日ごとに全件を登録する */
export const PUT = handle(async (req: Request, { params }: Ctx) => {
  const user = await requireUser(['admin']);
  const t = typeOf(params);
  const body = await jsonBody<{ validFrom: string; items: unknown; format?: unknown }>(req);
  const format = formatOf(body.format);
  await saveMaster(t, body.validFrom, body.items, format);
  await audit(user.uid, 'master', `master:${t}`, { validFrom: body.validFrom, ...(t === 'condition-template' ? { format } : {}), items: body.items as never });
  return NextResponse.json({ ok: true });
});
