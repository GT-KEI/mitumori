import { NextResponse } from 'next/server';
import { HttpError, handle, requireUser } from '@/lib/server/auth';
import { audit } from '@/lib/server/audit';
import { deleteStamp, putStamp, stampCode } from '@/lib/server/stamps';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: { code: string } };

/** 社印の登録・差し替え（admin のみ）。multipart の file に PNG/JPEG */
export const PUT = handle(async (req: Request, { params }: Ctx) => {
  const user = await requireUser(['admin']);
  const code = stampCode(params.code);
  const form = await req.formData().catch(() => null);
  const file = form?.get('file');
  if (!(file instanceof Blob)) throw new HttpError(400, '画像ファイルを選んでください');
  const r = await putStamp(code, Buffer.from(await file.arrayBuffer()), user.uid);
  await audit(user.uid, 'stamp_put', `stamp:${code}`, r);
  return NextResponse.json({ ok: true });
});

/** 社印の削除（admin のみ）。削除後は社名から作る角印になる */
export const DELETE = handle(async (_req: Request, { params }: Ctx) => {
  const user = await requireUser(['admin']);
  const code = stampCode(params.code);
  await deleteStamp(code);
  await audit(user.uid, 'stamp_delete', `stamp:${code}`);
  return NextResponse.json({ ok: true });
});
