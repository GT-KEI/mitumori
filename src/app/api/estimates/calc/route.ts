import { NextResponse } from 'next/server';
import { handle, requireUser } from '@/lib/server/auth';
import { jsonBody } from '@/lib/server/params';
import { loadMasterSnapshot } from '@/lib/server/masters';
import { calculate } from '@/lib/calc';
import { validateInput } from '@/lib/estimate/validate';
import type { EstimateInput, MasterSnapshot } from '@/lib/calc/types';

export const runtime = 'nodejs';

/** 保存せずに計算だけ行う（master 省略時は現在のマスタ） */
export const POST = handle(async (req: Request) => {
  await requireUser(['admin', 'editor']);
  const body = await jsonBody<{ input: EstimateInput; master?: MasterSnapshot }>(req);
  const master = body.master ?? (await loadMasterSnapshot(body.input.format));
  return NextResponse.json({
    result: calculate(body.input, master),
    fieldErrors: validateInput(body.input, master),
  });
});
