import { z } from 'zod';
import { prisma } from './db';
import { HttpError } from './auth';
import type { EstimateFormat, ManualLineInput, MasterSnapshot } from '../calc/types';
import { todayIso } from '../format';
import { OPTIONS } from '../calc/defaults';
import { manualSetKey } from '../calc/master';
import { getMethods, methodCompanies } from './methods';
import { MAX_MANUAL_LINES } from '../calc/manual';
import { manualLineSchema } from '../estimate/validate';

/**
 * マスタは「適用開始日（valid_from）ごとの全件セット」で持つ。
 * ある日付に有効なのは、その日以前で最も新しい valid_from のセット。
 */
export const MASTER_TYPES = ['unit-price', 'machine', 'backhoe', 'test-price', 'company', 'condition-template', 'manual-line'] as const;
export type MasterType = (typeof MASTER_TYPES)[number];
/** 工法などの区分ごとに別のセットを持ち、行の順番があるマスタ */
const isSorted = (t: MasterType) => t === 'condition-template' || t === 'manual-line';

const dateOnly = (iso: string) => new Date(`${iso}T00:00:00Z`);
const isoOf = (d: Date) => d.toISOString().slice(0, 10);

const tables = {
  'unit-price': () => prisma.mUnitPrice,
  machine: () => prisma.mMachine,
  backhoe: () => prisma.mBackhoe,
  'test-price': () => prisma.mTestPrice,
  company: () => prisma.mCompany,
  'condition-template': () => prisma.mConditionTemplate,
  'manual-line': () => prisma.mManualLineTemplate,
};

// どのテーブルも validFrom を持つので、共通の最小インターフェースで扱う
type AnyDelegate = {
  findFirst(args: unknown): Promise<{ validFrom: Date } | null>;
  findMany(args: unknown): Promise<Record<string, unknown>[]>;
};
const table = (t: MasterType) => tables[t]() as unknown as AnyDelegate;

/** 見積条件文の区分：METHOD_0（見積の形式）・METHOD_1（手入力だけ。GT⇔ES見積形式は空）・METHOD_2（工法） */
export interface ConditionKey {
  format: EstimateFormat;
  method1Name: string;
  methodName: string;
}
const DEFAULT_KEY: ConditionKey = { format: 'standard', method1Name: '', methodName: OPTIONS.methodName[0] };

/** 会社情報のうち、工法表記マスタ（methods.ts）に分ける前の METHOD_0〜2 の行。使わない */
const OLD_METHOD = 'METHOD_';

/** 見積条件文・内訳明細書（手入力だけ）は区分ごとに別のセットとして持つ */
const scope = (t: MasterType, { format, method1Name, methodName }: ConditionKey) =>
  t === 'condition-template'
    ? { format, method1Name, methodName }
    : t === 'manual-line'
      ? { method1Name, methodName }
      : t === 'company'
        ? { NOT: { code: { startsWith: OLD_METHOD } } }
        : {};

async function effectiveDate(t: MasterType, date: string, key: ConditionKey): Promise<Date | null> {
  const r = await table(t).findFirst({
    where: { validFrom: { lte: dateOnly(date) }, ...scope(t, key) },
    orderBy: { validFrom: 'desc' },
    select: { validFrom: true },
  });
  return r?.validFrom ?? null;
}

async function rowsAt(t: MasterType, date: string, key: ConditionKey = DEFAULT_KEY) {
  const vf = await effectiveDate(t, date, key);
  if (!vf) return { validFrom: null as string | null, rows: [] as Record<string, unknown>[] };
  const orderBy =
    t === 'unit-price' ? { diameterMm: 'desc' } : isSorted(t) ? { sortNo: 'asc' } : { id: 'asc' };
  const rows = await table(t).findMany({ where: { validFrom: vf, ...scope(t, key) }, orderBy });
  return { validFrom: isoOf(vf), rows };
}

const n = (v: unknown) => Number(v);

const nOrNull = (v: unknown) => (v === null ? null : Number(v));
const toManualLine = (r: Record<string, unknown>): ManualLineInput => ({
  kind: r.kind as ManualLineInput['kind'],
  name: String(r.name),
  spec: String(r.spec),
  unit: String(r.unit),
  qty: nOrNull(r.qty),
  unitPrice: nOrNull(r.unitPrice),
  amount: nOrNull(r.amount),
  remark: String(r.remark),
});

/** 見積条件文。手入力用で未登録の工法は、GT⇔ES見積形式の同じ工法（METHOD_2）の条件文を使う */
async function conditionTexts(date: string, key: ConditionKey): Promise<string[]> {
  const texts = async (k: ConditionKey) => (await rowsAt('condition-template', date, k)).rows.map((r) => String(r.text));
  const own = await texts(key);
  return own.length || key.format !== 'manual' ? own : texts({ format: 'standard', method1Name: '', methodName: key.methodName });
}

/** 見積に使うマスタ一式。見積条件文は見積の形式に合わせて取り、内訳明細書は手入力用のときだけ付ける */
export async function loadMasterSnapshot(format: EstimateFormat = 'standard', date = todayIso()): Promise<MasterSnapshot> {
  const [u, m, b, tp, c] = await Promise.all(MASTER_TYPES.filter((t) => !isSorted(t)).map((t) => rowsAt(t, date)));
  const methods = await getMethods();
  const keys: { id: string; key: ConditionKey }[] =
    format === 'manual'
      ? methods.manual.flatMap((g) =>
          g.methods.map((m) => ({ id: manualSetKey(g.name, m), key: { format, method1Name: g.name, methodName: m } })),
        )
      : methods.standard.map((m) => ({ id: m, key: { format, method1Name: '', methodName: m } }));
  const sets = await Promise.all(
    keys.map(async ({ id, key }) => [id, await conditionTexts(date, key)] as const),
  );
  const conditions = {
    conditionTemplates: [],
    conditionSets: Object.fromEntries(sets),
  };
  const lineSets =
    format === 'manual'
      ? await Promise.all(keys.map(async ({ id, key }) => [id, (await rowsAt('manual-line', date, key)).rows.map(toManualLine)] as const))
      : null;
  return {
    unitPrices: u.rows.map((r) => ({
      diameterMm: n(r.diameterMm),
      improvePrice: n(r.improvePrice),
      emptyPrice: n(r.emptyPrice),
      headPrice: n(r.headPrice),
    })),
    machines: m.rows.map((r) => ({
      code: r.code as MasterSnapshot['machines'][number]['code'],
      transportFee: n(r.transportFee),
      assemblyFee: n(r.assemblyFee),
      dailyRate: n(r.dailyRate),
    })),
    backhoes: b.rows.map((r) => ({
      code: r.code as MasterSnapshot['backhoes'][number]['code'],
      transportFee: n(r.transportFee),
      dailyRate: n(r.dailyRate),
    })),
    testPrices: tp.rows.map((r) => ({ code: String(r.code), name: String(r.name), price: n(r.price), unit: String(r.unit) })),
    companies: [
      ...c.rows.map((r) => ({
        code: String(r.code),
        name: String(r.name),
        address: String(r.address),
        tel: String(r.tel),
        fax: String(r.fax),
      })),
      ...methodCompanies(methods),
    ],
    ...conditions,
    ...(lineSets ? { manualLineSets: Object.fromEntries(lineSets), manualMethods: methods.manual } : { standardMethods: methods.standard }),
  };
}

/** マスタ画面用：指定日に有効なセットと、登録済みの適用開始日の一覧 */
export async function getMaster(t: MasterType, date = todayIso(), key: ConditionKey = DEFAULT_KEY) {
  const cur = await rowsAt(t, date, key);
  const revs = (await table(t).findMany({
    where: scope(t, key),
    distinct: ['validFrom'],
    select: { validFrom: true },
    orderBy: { validFrom: 'desc' },
  })) as { validFrom: Date }[];
  const items = cur.rows.map((r) => {
    const { id: _id, validFrom: _vf, ...rest } = r;
    return Object.fromEntries(Object.entries(rest).map(([k, v]) => [k, typeof v === 'object' && v !== null ? Number(v) : v]));
  });
  return { validFrom: cur.validFrom, items: t === 'test-price' ? cementOrgAfterCement(items) : items, revisions: revs.map((r) => isoOf(r.validFrom)) };
}

/** 試験・諸単価：固化材の2行（CEMENT → CEMENT_ORG）を並べて表示する（CEMENT_ORG は後から追加したため登録順だと末尾になる） */
function cementOrgAfterCement<T extends Record<string, unknown>>(items: T[]): T[] {
  const org = items.find((i) => i.code === 'CEMENT_ORG');
  const at = items.findIndex((i) => i.code === 'CEMENT');
  if (!org || at < 0) return items;
  const rest = items.filter((i) => i !== org);
  rest.splice(rest.findIndex((i) => i.code === 'CEMENT') + 1, 0, org);
  return rest;
}

const money = z.coerce.number().min(0);
const schemas = {
  'unit-price': z.array(
    z.object({ diameterMm: z.coerce.number().int().positive(), improvePrice: money, emptyPrice: money, headPrice: money }),
  ),
  machine: z.array(
    z.object({ code: z.enum(['GI130', 'GI80', 'GI50']), transportFee: money, assemblyFee: money, dailyRate: money }),
  ),
  backhoe: z.array(z.object({ code: z.enum(['ミニ', '0.25', '0.45', '0.7']), transportFee: money, dailyRate: money })),
  'test-price': z.array(z.object({ code: z.string().min(1), name: z.string().min(1), price: money, unit: z.string() })),
  company: z.array(
    z.object({
      code: z.string().min(1).refine((c) => !c.startsWith(OLD_METHOD), '工法は「工法表記」で登録してください'),
      name: z.string().min(1),
      address: z
        .string()
        .default('')
        .transform((s) => s.replace(/\r\n?/g, '\n'))
        .refine((s) => s.split('\n').length <= 2, '住所は2行までです'),
      tel: z.string().default(''),
      fax: z.string().default(''),
    }),
  ),
  'condition-template': z.array(z.object({ text: z.string().min(1) })),
  'manual-line': z.array(manualLineSchema).max(MAX_MANUAL_LINES),
};

/** 指定の適用開始日のセットを丸ごと置き換える */
export async function saveMaster(t: MasterType, validFromIso: string, rawItems: unknown, key: ConditionKey = DEFAULT_KEY) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(validFromIso)) throw new HttpError(400, '適用開始日が不正です');
  const parsed = schemas[t].safeParse(rawItems);
  if (!parsed.success) {
    // 内訳明細書は行が多いので、最初の誤りの場所と理由も出す
    const i = parsed.error.issues[0];
    const detail = t === 'company' ? `（${i.message}）` : t !== 'manual-line' ? '' : typeof i.path[0] === 'number' ? `（${i.path[0] + 1}行目：${i.message}）` : `（行数は最大${MAX_MANUAL_LINES}行です）`;
    throw new HttpError(400, `入力内容に誤りがあります${detail}`, { issues: parsed.error.issues });
  }
  const validFrom = dateOnly(validFromIso);
  const items = parsed.data as Record<string, unknown>[];
  const keyOf = (it: Record<string, unknown>) => String(it.diameterMm ?? it.code ?? '');
  if (!isSorted(t)) {
    const keys = items.map(keyOf);
    if (new Set(keys).size !== keys.length) throw new HttpError(400, 'キー（径・コード）が重複しています');
  }

  await prisma.$transaction(async (tx) => {
    switch (t) {
      case 'unit-price':
        await tx.mUnitPrice.deleteMany({ where: { validFrom } });
        await tx.mUnitPrice.createMany({ data: (items as z.infer<(typeof schemas)['unit-price']>).map((i) => ({ ...i, validFrom })) });
        break;
      case 'machine':
        await tx.mMachine.deleteMany({ where: { validFrom } });
        await tx.mMachine.createMany({ data: (items as z.infer<(typeof schemas)['machine']>).map((i) => ({ ...i, validFrom })) });
        break;
      case 'backhoe':
        await tx.mBackhoe.deleteMany({ where: { validFrom } });
        await tx.mBackhoe.createMany({ data: (items as z.infer<(typeof schemas)['backhoe']>).map((i) => ({ ...i, validFrom })) });
        break;
      case 'test-price':
        await tx.mTestPrice.deleteMany({ where: { validFrom } });
        await tx.mTestPrice.createMany({ data: (items as z.infer<(typeof schemas)['test-price']>).map((i) => ({ ...i, validFrom })) });
        break;
      case 'company':
        await tx.mCompany.deleteMany({ where: { validFrom, ...scope(t, key) } });
        await tx.mCompany.createMany({ data: (items as z.infer<(typeof schemas)['company']>).map((i) => ({ ...i, validFrom })) });
        break;
      case 'condition-template':
        await tx.mConditionTemplate.deleteMany({ where: { validFrom, ...key } });
        await tx.mConditionTemplate.createMany({
          data: (items as { text: string }[]).map((i, idx) => ({ ...key, sortNo: idx + 1, text: i.text, validFrom })),
        });
        break;
      case 'manual-line':
        await tx.mManualLineTemplate.deleteMany({ where: { validFrom, method1Name: key.method1Name, methodName: key.methodName } });
        await tx.mManualLineTemplate.createMany({
          data: (items as unknown as ManualLineInput[]).map((i, idx) => ({ ...i, sortNo: idx + 1, validFrom, method1Name: key.method1Name, methodName: key.methodName })),
        });
        break;
    }
  });
}

export function isMasterType(s: string): s is MasterType {
  return (MASTER_TYPES as readonly string[]).includes(s);
}
