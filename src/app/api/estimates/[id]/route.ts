import { NextResponse } from 'next/server';
import { HttpError, handle, requireUser } from '@/lib/server/auth';
import { audit } from '@/lib/server/audit';
import { intParam, jsonBody } from '@/lib/server/params';
import { deleteEstimate, getEstimateDto, saveEstimate } from '@/lib/estimate/service';
import type { EstimateInput } from '@/lib/calc/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: { id: string } };

export const GET = handle(async (_req: Request, { params }: Ctx) => {
  const user = await requireUser();
  return NextResponse.json(await getEstimateDto(intParam(params.id), user));
});

/** 保存（version 必須、不一致なら 409） */
export const PUT = handle(async (req: Request, { params }: Ctx) => {
  const user = await requireUser(['admin', 'editor']);
  const id = intParam(params.id);
  const body = await jsonBody<{ input: EstimateInput; version: number; refreshMaster?: boolean }>(req);
  if (!Number.isInteger(body.version)) throw new HttpError(400, 'version が必要です');
  const r = await saveEstimate(id, user, body.input, body.version, { refreshMaster: !!body.refreshMaster });
  await audit(user.uid, 'save', `estimate:${id}`, { version: r.version, refreshMaster: !!body.refreshMaster });
  return NextResponse.json({ version: r.version, result: r.result });
});

/** 論理削除。?hard=1 は管理者のみ完全削除 */
export const DELETE = handle(async (req: Request, { params }: Ctx) => {
  const hard = new URL(req.url).searchParams.get('hard') === '1';
  const user = await requireUser(hard ? ['admin'] : ['admin', 'editor']);
  const id = intParam(params.id);
  await deleteEstimate(id, hard);
  await audit(user.uid, hard ? 'hard_delete' : 'delete', `estimate:${id}`);
  return NextResponse.json({ ok: true });
});
