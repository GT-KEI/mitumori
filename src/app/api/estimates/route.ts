import { NextResponse } from 'next/server';
import { HttpError, handle, requireUser } from '@/lib/server/auth';
import { audit } from '@/lib/server/audit';
import { loadMasterSnapshot } from '@/lib/server/masters';
import { createEstimate, listEstimates } from '@/lib/estimate/service';
import { defaultInput, isFormat } from '@/lib/calc/defaults';
import { todayIso } from '@/lib/format';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** 一覧・検索（工事名・客先名・見積番号・工法） */
export const GET = handle(async (req: Request) => {
  const user = await requireUser();
  const sp = new URL(req.url).searchParams;
  const rows = await listEstimates({
    q: sp.get('q') ?? undefined,
    status: sp.get('status') ?? undefined,
    from: sp.get('from') ?? undefined,
    to: sp.get('to') ?? undefined,
  });
  return NextResponse.json({ rows, role: user.role });
});

/** 新規作成（既定値で作り、編集画面へ）。?format=standard（GT⇔ES見積形式）| manual（手入力用） */
export const POST = handle(async (req: Request) => {
  const user = await requireUser(['admin', 'editor']);
  const format = new URL(req.url).searchParams.get('format') ?? 'standard';
  if (!isFormat(format)) throw new HttpError(400, '見積の形式が不正です');
  const master = await loadMasterSnapshot(format);
  const id = await createEstimate(user, defaultInput(master, todayIso(), format), master);
  await audit(user.uid, 'create', `estimate:${id}`, { format });
  return NextResponse.json({ id }, { status: 201 });
});
