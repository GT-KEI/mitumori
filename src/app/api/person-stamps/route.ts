import { NextResponse } from 'next/server';
import { HttpError, handle, requireUser } from '@/lib/server/auth';
import { audit } from '@/lib/server/audit';
import { addPersonStamp, listPersonStamps, personName } from '@/lib/server/stamps';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** 担当者印の一覧（画像つき）。社内向けなので admin・editor のみ */
export const GET = handle(async () => {
  await requireUser(['admin', 'editor']);
  return NextResponse.json({ items: await listPersonStamps() });
});

/** 担当者印の登録（admin のみ）。multipart の name と file（PNG/JPEG） */
export const POST = handle(async (req: Request) => {
  const user = await requireUser(['admin']);
  const form = await req.formData().catch(() => null);
  const name = personName(form?.get('name'));
  const file = form?.get('file');
  if (!(file instanceof Blob)) throw new HttpError(400, '画像ファイルを選んでください');
  const r = await addPersonStamp(name, Buffer.from(await file.arrayBuffer()), user.uid);
  await audit(user.uid, 'person_stamp_add', `person_stamp:${r.id}`, { name, size: r.size });
  return NextResponse.json({ ok: true, id: r.id });
});