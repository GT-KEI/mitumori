// 初期データ：元Excelの単価（要領書 5章）と初期管理者
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { DEFAULT_MASTER } from '../src/lib/calc/defaults';

const prisma = new PrismaClient();
const validFrom = new Date('2025-01-01T00:00:00Z');

async function main() {
  const m = DEFAULT_MASTER;
  const empty = async (n: () => Promise<number>) => (await n()) === 0;

  if (await empty(() => prisma.mUnitPrice.count())) {
    await prisma.mUnitPrice.createMany({ data: m.unitPrices.map((x) => ({ ...x, validFrom })) });
  }
  if (await empty(() => prisma.mMachine.count())) {
    await prisma.mMachine.createMany({ data: m.machines.map((x) => ({ ...x, validFrom })) });
  }
  if (await empty(() => prisma.mBackhoe.count())) {
    await prisma.mBackhoe.createMany({ data: m.backhoes.map((x) => ({ ...x, validFrom })) });
  }
  if (await empty(() => prisma.mTestPrice.count())) {
    await prisma.mTestPrice.createMany({ data: m.testPrices.map((x) => ({ ...x, validFrom })) });
  }
  if (await empty(() => prisma.mCompany.count())) {
    await prisma.mCompany.createMany({ data: m.companies.map((x) => ({ ...x, validFrom })) });
  }

  // 見積条件文：元Excel「見積条件」シートの①〜⑱を prisma/condition-templates.json（文字列の配列）に入れておく
  const condFile = path.join(__dirname, 'condition-templates.json');
  if (existsSync(condFile) && (await empty(() => prisma.mConditionTemplate.count()))) {
    const texts = JSON.parse(readFileSync(condFile, 'utf8')) as string[];
    await prisma.mConditionTemplate.createMany({
      data: texts.filter((t) => t.trim()).map((text, i) => ({ sortNo: i + 1, text, validFrom })),
    });
  }

  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (email && password) {
    if (password.length < 12) throw new Error('ADMIN_PASSWORD は12文字以上にしてください');
    const exists = await prisma.user.findUnique({ where: { email } });
    if (!exists) {
      await prisma.user.create({
        data: { email, name: process.env.ADMIN_NAME || '管理者', role: 'admin', passwordHash: await bcrypt.hash(password, 10) },
      });
      console.log(`管理者 ${email} を作成しました`);
    }
  }
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
