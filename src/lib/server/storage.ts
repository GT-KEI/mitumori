// 発行済みPDFの保存先。S3_BUCKET があれば S3互換ストレージ（AWS S3・Cloudflare R2 など）、なければローカル
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';

let s3: S3Client | null = null;
function client() {
  if (!s3) {
    s3 = new S3Client({
      region: process.env.S3_REGION || 'ap-northeast-1',
      endpoint: process.env.S3_ENDPOINT || undefined,
      forcePathStyle: !!process.env.S3_ENDPOINT,
      credentials: process.env.S3_ACCESS_KEY_ID
        ? { accessKeyId: process.env.S3_ACCESS_KEY_ID, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? '' }
        : undefined,
    });
  }
  return s3;
}

/** Vercel はプロジェクト直下に書き込めないので /tmp（一時的。永続化するには S3_BUCKET を設定） */
const localDir = () => path.resolve(process.env.LOCAL_STORAGE_DIR || (process.env.VERCEL ? '/tmp/storage' : './storage'));

export async function putFile(key: string, body: Buffer, contentType: string): Promise<string> {
  const bucket = process.env.S3_BUCKET;
  if (bucket) {
    await client().send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: body, ContentType: contentType }));
    return `s3://${bucket}/${key}`;
  }
  const full = path.join(localDir(), key);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, body);
  return `file://${key}`;
}

export async function getFile(stored: string): Promise<Buffer> {
  if (stored.startsWith('s3://')) {
    const [, , bucket, ...rest] = stored.split('/');
    const out = await client().send(new GetObjectCommand({ Bucket: bucket, Key: rest.join('/') }));
    return Buffer.from(await out.Body!.transformToByteArray());
  }
  const key = stored.replace(/^file:\/\//, '');
  const full = path.resolve(localDir(), key);
  if (!full.startsWith(localDir())) throw new Error('invalid path');
  return readFile(full);
}
