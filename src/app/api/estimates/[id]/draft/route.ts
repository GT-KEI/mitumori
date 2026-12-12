import { NextResponse } from 'next/server';
import { handle, requireUser } from '@/lib/server/auth';
import { intParam, jsonBody } from '@/lib/server/params';
import { saveDraft } from '@/lib/estimate/service';
import type { EstimateInput } from '@/lib/calc/types';

export const runtime = 'nodejs';

/** 下書きの自動保存（版は増やさない） */
export const PUT = handle(async (req: Request, { params }: { params: { id: string } }) => {
  await requireUser(['admin', 'editor']);
  const body = await jsonBody<{ input: EstimateInput }>(req);
  await saveDraft(intParam(params.id), body.input);
  return NextResponse.json({ ok: true, savedAt: new Date().toISOString() });
});
