import { NextResponse } from 'next/server';
import { HttpError, canSeeInternal, handle, requireUser } from '@/lib/server/auth';
import { audit } from '@/lib/server/audit';
import { jsonBody } from '@/lib/server/params';
import { OPTIONS, isFormat } from '@/lib/calc/defaults';
import { getMethods } from '@/lib/server/methods';
import { getMaster, isMasterType, saveMaster, type ConditionKey, type MasterType } from '@/lib/server/masters';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: { type: string } };

function typeOf(params: Ctx['params']) {
  if (!isMasterType(params.type)) throw new HttpError(404, 'マスタの種類が不正です');
  return params.type;
}

/**
 * 見積条件文・内訳明細書の区分：METHOD_0（format＝standard / manual）、METHOD_1（method1＝手入力だけ）、METHOD_2（method）。
 * GT⇔ES見積形式は固定の工法（省略時は先頭）、手入力は工法表記マスタに登録した組だけ。
 * 内訳明細書（manual-line）の METHOD_0 は手入力だけ
 */
async function conditionKey(t: MasterType, format: unknown, method1: unknown, method: unknown): Promise<ConditionKey> {
  const f = format || (t === 'manual-line' ? 'manual' : 'standard');
  if (!isFormat(f) || (t === 'manual-line' && f !== 'manual')) throw new HttpError(400, '見積の形式が不正です');
  if (f === 'manual' && (t === 'manual-line' || t === 'condition-template')) {
    const g = (await getMethods()).manual.find((x) => x.name === method1);
    if (!g || !g.methods.includes(method as string)) throw new HttpError(400, '工法が工法表記マスタにありません。画面を開き直してください');
    return { format: f, method1Name: g.name, methodName: method as string };
  }
  const m = method || OPTIONS.methodName[0];
  if (!(OPTIONS.methodName as readonly unknown[]).includes(m)) throw new HttpError(400, '工法が不正です');
  return { format: f, method1Name: '', methodName: m as string };
}

/** マスタ参照（?date= の時点で有効なセット）。単価は社内情報なので viewer は不可 */
export const GET = handle(async (req: Request, { params }: Ctx) => {
  const user = await requireUser();
  const t = typeOf(params);
  if (!canSeeInternal(user.role) && t !== 'condition-template' && t !== 'company') throw new HttpError(403, '権限がありません');
  const sp = new URL(req.url).searchParams;
  return NextResponse.json(await getMaster(t, sp.get('date') ?? undefined, await conditionKey(t, sp.get('format'), sp.get('method1'), sp.get('method'))));
});

/** マスタ更新（admin のみ）。適用開始日ごとに全件を登録する */
export const PUT = handle(async (req: Request, { params }: Ctx) => {
  const user = await requireUser(['admin']);
  const t = typeOf(params);
  const body = await jsonBody<{ validFrom: string; items: unknown; format?: unknown; method1?: unknown; method?: unknown }>(req);
  const key = await conditionKey(t, body.format, body.method1, body.method);
  await saveMaster(t, body.validFrom, body.items, key);
  await audit(user.uid, 'master', `master:${t}`, { validFrom: body.validFrom, ...(t === 'condition-template' || t === 'manual-line' ? { ...key } : {}), items: body.items as never });
  return NextResponse.json({ ok: true });
});
