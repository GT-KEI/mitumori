import { NextResponse } from 'next/server';
import { handle, requireUser } from '@/lib/server/auth';
import { audit } from '@/lib/server/audit';
import { jsonBody } from '@/lib/server/params';
import { getMethods, saveMethods } from '@/lib/server/methods';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** 工法表記マスタ（名称だけなので viewer も可） */
export const GET = handle(async () => {
  await requireUser();
  return NextResponse.json(await getMethods());
});

/** 工法表記の更新（admin のみ）。一覧を丸ごと置き換える */
export const PUT = handle(async (req: Request) => {
  const user = await requireUser(['admin']);
  const detail = await saveMethods(await jsonBody(req));
  await audit(user.uid, 'master', 'master:method', detail as never);
  return NextResponse.json(await getMethods());
});
