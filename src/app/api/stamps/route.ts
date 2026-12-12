import { NextResponse } from 'next/server';
import { handle, requireUser } from '@/lib/server/auth';
import { listStamps } from '@/lib/server/stamps';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** 社印の一覧（画像つき）。社内向けなので admin・editor のみ */
export const GET = handle(async () => {
  await requireUser(['admin', 'editor']);
  return NextResponse.json({ items: await listStamps() });
});
