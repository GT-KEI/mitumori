// 初期データ：元Excelの単価（要領書 5章）と初期管理者
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { DEFAULT_MANUAL_METHODS, DEFAULT_MASTER, OPTIONS } from '../src/lib/calc/defaults';
import { PASSWORD_MIN, isLoginId } from '../src/lib/loginId';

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
    await prisma.mCompany.createMany({ data: m.companies.filter((x) => !x.code.startsWith('METHOD_')).map((x) => ({ ...x, validFrom })) });
  }
  // 工法表記（METHOD_1 は固定なので持たない）
  if (await empty(() => prisma.mMethodSetting.count())) {
    await prisma.mMethodSetting.createMany({
      data: m.companies.filter((x) => x.code === 'METHOD_0').map(({ code, name }) => ({ code, name })),
    });
  }
  if (await empty(() => prisma.mMethod.count())) {
    await prisma.mMethod.createMany({
      data: [
        ...OPTIONS.methodName.map((methodName) => ({ format: 'standard', method1Name: '', methodName })),
        ...DEFAULT_MANUAL_METHODS.flatMap((g) => g.methods.map((methodName) => ({ format: 'manual', method1Name: g.name, methodName }))),
      ].map((x, i) => ({ ...x, sortNo: i + 1 })),
    });
  }

  // 見積条件文：元Excel「見積条件」シートの①〜⑱を prisma/condition-templates.json（文字列の配列）に入れておく
  const condFile = path.join(__dirname, 'condition-templates.json');
  if (existsSync(condFile) && (await empty(() => prisma.mConditionTemplate.count()))) {
    const texts = JSON.parse(readFileSync(condFile, 'utf8')) as string[];
    // 条件文は工法（METHOD_2）ごとに持つ。初期値はどの工法も同じ
    await prisma.mConditionTemplate.createMany({
      data: OPTIONS.methodName.flatMap((methodName) =>
        texts.filter((t) => t.trim()).map((text, i) => ({ sortNo: i + 1, text, validFrom, methodName })),
      ),
    });
  }

  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (email && password) {
    if (password.length < PASSWORD_MIN) throw new Error(`ADMIN_PASSWORD は${PASSWORD_MIN}文字以上にしてください`);
    if (!isLoginId(email)) throw new Error('ADMIN_EMAIL はメールアドレス、または英数字と - _ . の3〜50文字にしてください');
    const exists = await prisma.user.findUnique({ where: { email } });
    if (!exists) {
      await prisma.user.create({
        data: { email, name: process.env.ADMIN_NAME || '管理者', role: 'admin', passwordHash: await bcrypt.hash(password, 10) },
      });
      console.log(`管理者 ${email} を作成しました`);
    }
  }
}

/** 社印の初期データ：prisma/stamps/<会社コード>.png|jpg を、まだ登録が無い会社だけ取り込む（以後はマスタ画面で管理） */
async function seedStamps() {
  const dir = path.join(__dirname, 'stamps');
  if (!existsSync(dir)) return;
  for (const file of readdirSync(dir)) {
    const m = /^([A-Z0-9_]+)\.(png|jpe?g)$/i.exec(file);
    if (!m) continue;
    const code = m[1].toUpperCase();
    if (await prisma.mStamp.findUnique({ where: { code }, select: { code: true } })) continue;
    const mime = m[2].toLowerCase() === 'png' ? 'image/png' : 'image/jpeg';
    await prisma.mStamp.create({ data: { code, mime, data: readFileSync(path.join(dir, file)) } });
    console.log(`社印 ${code} を登録しました`);
  }
}

main()
  .then(seedStamps)
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
