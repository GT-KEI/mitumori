import { NextResponse } from 'next/server';
import { handle, requireUser } from '@/lib/server/auth';
import { suggestions } from '@/lib/estimate/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = handle(async () => {
  await requireUser();
  return NextResponse.json(await suggestions());
});
