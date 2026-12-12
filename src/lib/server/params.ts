import { HttpError } from './auth';

export function intParam(v: string | undefined, label = 'id'): number {
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw new HttpError(400, `${label} が不正です`);
  return n;
}

export async function jsonBody<T>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw new HttpError(400, 'リクエストの形式が不正です');
  }
}
