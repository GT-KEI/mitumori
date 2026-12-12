import { NextResponse } from 'next/server';
import { handle, requireUser } from '@/lib/server/auth';
import { audit } from '@/lib/server/audit';
import { deletePersonStamp, personId, personName, updatePersonStamp } from '@/lib/server/stamps';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: { id: string } };

/** 担当者印の差し替え（admin のみ）。multipart の file（画像）と name（名前）のどちらか、または両方 */
export const PUT = handle(async (req: Request, { params }: Ctx) => {
  const user = await requireUser(['admin']);
  const id = personId(params.id);
  const form = await req.formData().catch(() => null);
  const rawName = form?.get('name');
  const name = rawName === null || rawName === undefined ? null : personName(rawName);
  const file = form?.get('file');
  const buf = file instanceof Blob ? Buffer.from(await file.arrayBuffer()) : null;
  const r = await updatePersonStamp(id, name, buf, user.uid);
  await audit(user.uid, 'person_stamp_put', `person_stamp:${id}`, r);
  return NextResponse.json({ ok: true });
});

/** 担当者印の削除（admin のみ） */
export const DELETE = handle(async (_req: Request, { params }: Ctx) => {
  const user = await requireUser(['admin']);
  const id = personId(params.id);
  await deletePersonStamp(id);
  await audit(user.uid, 'person_stamp_delete', `person_stamp:${id}`);
  return NextResponse.json({ ok: true });
});
