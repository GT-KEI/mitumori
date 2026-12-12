import { NextResponse } from 'next/server';
import { HttpError, handle, requireUser } from '@/lib/server/auth';
import { audit } from '@/lib/server/audit';
import { importExcel } from '@/lib/server/excelImport';
import { createEstimate } from '@/lib/estimate/service';

export const runtime = 'nodejs';

/** 元Excelの取込 → 新規見積（単価は最新マスタ） */
export const POST = handle(async (req: Request) => {
  const user = await requireUser(['admin', 'editor']);
  const form = await req.formData();
  const file = form.get('file');
  if (!(file instanceof File)) throw new HttpError(400, 'ファイルを選択してください');
  if (file.size > 10 * 1024 * 1024) throw new HttpError(400, 'ファイルが大きすぎます（10MBまで）');
  const input = await importExcel(Buffer.from(await file.arrayBuffer()));
  const id = await createEstimate(user, input);
  await audit(user.uid, 'import_excel', `estimate:${id}`, { fileName: file.name });
  return NextResponse.json({ id }, { status: 201 });
});
