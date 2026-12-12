import type { Prisma } from '@prisma/client';
import { prisma } from './db';

/** 保存・削除・PDF発行・マスタ変更などを記録（誰が・いつ・何を） */
export async function audit(userId: number | null, action: string, target: string, detail?: Prisma.InputJsonValue) {
  await prisma.auditLog.create({ data: { userId, action, target, detail } });
}
