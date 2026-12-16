import { NextResponse } from 'next/server';
import { HttpError, canSeeInternal, handle, requireUser } from '@/lib/server/auth';
import { audit } from '@/lib/server/audit';
import { jsonBody } from '@/lib/server/params';
import { OPTIONS, isFormat } from '@/lib/calc/defaults';
import { getMaster, isMasterType, saveMaster, type ConditionKey } from '@/lib/server/masters';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: { type: string } };

function typeOf(params: Ctx['params']) {
  if (!isMasterType(params.type)) throw new HttpError(404, 'マスタの種類が不正です');
  return params.type;
}

/** 見積条件文の区分：METHOD_1（format＝standard / manual）と METHOD_2（method＝工法名。manual は空＝自由入力も可）。standard の省略時は先頭 */
function conditionKey(format: unknown, method: unknown): ConditionKey {
  const f = format || 'standard';
  if (!isFormat(f)) throw new HttpError(400, '見積の形式が不正です');
  if (f === 'manual' && !method) return { format: f, methodName: '' };
  const m = method || OPTIONS.methodName[0];
  if (!(OPTIONS.methodName as readonly unknown[]).includes(m)) throw new HttpError(400, '工法が不正です');
  return { format: f, methodName: m as string };
}

/** マスタ参照（?date= の時点で有効なセット）。単価は社内情報なので viewer は不可 */
export const GET = handle(async (req: Request, { params }: Ctx) => {
  const user = await requireUser();
  const t = typeOf(params);
  if (!canSeeInternal(user.role) && t !== 'condition-template' && t !== 'company') throw new HttpError(403, '権限がありません');
  const sp = new URL(req.url).searchParams;
  return NextResponse.json(await getMaster(t, sp.get('date') ?? undefined, conditionKey(sp.get('format'), sp.get('method'))));
});

/** マスタ更新（admin のみ）。適用開始日ごとに全件を登録する */
export const PUT = handle(async (req: Request, { params }: Ctx) => {
  const user = await requireUser(['admin']);
  const t = typeOf(params);
  const body = await jsonBody<{ validFrom: string; items: unknown; format?: unknown; method?: unknown }>(req);
  const key = conditionKey(body.format, body.method);
  await saveMaster(t, body.validFrom, body.items, key);
  await audit(user.uid, 'master', `master:${t}`, { validFrom: body.validFrom, ...(t === 'condition-template' ? { ...key } : {}), items: body.items as never });
  return NextResponse.json({ ok: true });
});
