import { PrismaClient } from '@prisma/client';

// schema.prisma の directUrl 用。未設定でも起動できるようにする（実行時の接続は DATABASE_URL だけを使う）
process.env.DIRECT_URL ||= process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;

const g = globalThis as unknown as { prisma?: PrismaClient };
export const prisma = g.prisma ?? new PrismaClient();
if (process.env.NODE_ENV !== 'production') g.prisma = prisma;
