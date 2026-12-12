// 社印（電子印）マスタ。画像は DB に保存する（Vercel ではファイルを書き換えられないため）
import { prisma } from './db';
import { HttpError } from './auth';

/** 1枚あたりの上限（鑑に 24mm 角で押すだけなので十分） */
export const STAMP_MAX_BYTES = 1024 * 1024;

const CODE_RE = /^[A-Z0-9_]{1,30}$/;

export function stampCode(code: string): string {
  if (!CODE_RE.test(code)) throw new HttpError(400, '会社コードが不正です');
  return code;
}

/** 中身の先頭バイトで形式を判定（拡張子や Content-Type は信用しない） */
function detectMime(buf: Buffer): string | null {
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  return null;
}

const dataUri = (mime: string, data: Uint8Array) => `data:${mime};base64,${Buffer.from(data).toString('base64')}`;

/** 一覧（プレビュー用に data URI も返す） */
export async function listStamps() {
  const rows = await prisma.mStamp.findMany({ orderBy: { code: 'asc' } });
  return rows.map((r) => ({ code: r.code, size: r.data.length, updatedAt: r.updatedAt.toISOString(), src: dataUri(r.mime, r.data) }));
}

/** 画像の検査（空・1MB超・PNG/JPEG 以外は 400） */
function checkImage(buf: Buffer): string {
  if (!buf.length) throw new HttpError(400, '画像ファイルを選んでください');
  if (buf.length > STAMP_MAX_BYTES) throw new HttpError(400, '画像は1MB以下にしてください');
  const mime = detectMime(buf);
  if (!mime) throw new HttpError(400, 'PNG か JPEG の画像を選んでください');
  return mime;
}

export async function putStamp(code: string, buf: Buffer, userId: number) {
  const mime = checkImage(buf);
  await prisma.mStamp.upsert({
    where: { code },
    create: { code, mime, data: buf, updatedBy: userId },
    update: { mime, data: buf, updatedBy: userId },
  });
  return { mime, size: buf.length };
}

export async function deleteStamp(code: string) {
  const r = await prisma.mStamp.deleteMany({ where: { code } });
  if (!r.count) throw new HttpError(404, 'この会社の社印は登録されていません');
}

/** 帳票用：会社コード → data URI（登録が無い会社は含めない＝社名から角印を自動生成） */
export async function stampDataUris(codes: string[]): Promise<Record<string, string>> {
  const rows = await prisma.mStamp.findMany({ where: { code: { in: codes } } });
  return Object.fromEntries(rows.map((r) => [r.code, dataUri(r.mime, r.data)]));
}

// ---- 担当者印（担当者ごとに1枚。名前で区別する） ----

/** 担当者名 → data URI（登録の無い名前は含まない） */
export async function personStampDataUris(names: string[]): Promise<Record<string, string>> {
  const list = [...new Set(names.filter(Boolean))];
  if (!list.length) return {};
  const rows = await prisma.mPersonStamp.findMany({ where: { name: { in: list } } });
  return Object.fromEntries(rows.map((r) => [r.name, dataUri(r.mime, r.data)]));
}

export function personName(name: unknown): string {
  const s = typeof name === 'string' ? name.trim() : '';
  if (!s) throw new HttpError(400, '担当者名を入力してください');
  if (s.length > 50) throw new HttpError(400, '担当者名は50文字以内で入力してください');
  return s;
}

export function personId(id: string): number {
  const n = Number(id);
  if (!Number.isInteger(n) || n <= 0) throw new HttpError(400, '担当者印の番号が不正です');
  return n;
}

/** 担当者名だけの一覧（見積の担当者選択用。画像は返さない） */
export async function listPersonNames() {
  const rows = await prisma.mPersonStamp.findMany({ orderBy: { id: 'asc' }, select: { name: true } });
  return rows.map((r) => r.name);
}

export async function listPersonStamps() {
  const rows = await prisma.mPersonStamp.findMany({ orderBy: { id: 'asc' } });
  return rows.map((r) => ({ id: r.id, name: r.name, size: r.data.length, updatedAt: r.updatedAt.toISOString(), src: dataUri(r.mime, r.data) }));
}

async function nameTaken(name: string, exceptId?: number) {
  const r = await prisma.mPersonStamp.findUnique({ where: { name } });
  return !!r && r.id !== exceptId;
}

export async function addPersonStamp(name: string, buf: Buffer, userId: number) {
  const mime = checkImage(buf);
  if (await nameTaken(name)) throw new HttpError(409, `「${name}」の担当者印は登録済みです。差し替えを使ってください`);
  const r = await prisma.mPersonStamp.create({ data: { name, mime, data: buf, updatedBy: userId } });
  return { id: r.id, mime, size: buf.length };
}

/** 差し替え（画像・名前のどちらか、または両方） */
export async function updatePersonStamp(id: number, name: string | null, buf: Buffer | null, userId: number) {
  const cur = await prisma.mPersonStamp.findUnique({ where: { id } });
  if (!cur) throw new HttpError(404, 'この担当者印は登録されていません');
  if (name && (await nameTaken(name, id))) throw new HttpError(409, `「${name}」の担当者印は登録済みです`);
  const img = buf ? { mime: checkImage(buf), data: buf } : {};
  await prisma.mPersonStamp.update({ where: { id }, data: { ...(name ? { name } : {}), ...img, updatedBy: userId } });
  return { name: name ?? cur.name, size: buf?.length };
}

export async function deletePersonStamp(id: number) {
  const r = await prisma.mPersonStamp.deleteMany({ where: { id } });
  if (!r.count) throw new HttpError(404, 'この担当者印は登録されていません');
}