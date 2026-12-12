import { NextResponse } from 'next/server';
import { handle, requireUser } from '@/lib/server/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = handle(async () => {
  const u = await requireUser();
  return NextResponse.json({ id: u.uid, name: u.name, role: u.role });
});
