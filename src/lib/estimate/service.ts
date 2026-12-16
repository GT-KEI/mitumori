import { Prisma } from '@prisma/client';
import { prisma } from '../server/db';
import { HttpError, canSeeInternal } from '../server/auth';
import { loadMasterSnapshot } from '../server/masters';
import { calculate } from '../calc';
import { conditionsOf } from '../calc/master';
import type { CalcResult, CostSheetColumn, EstimateFormat, EstimateInput, EstimateParams, ManualInput, MasterSnapshot } from '../calc/types';
import { DEFAULT_PARAMS, OPTIONS, QUANTITY_PARAMS, STANDARD_METHOD1 } from '../calc/defaults';
import { validateInput } from './validate';
import { redactInput, redactResult, type EstimateDto } from './view';
import type { SessionPayload } from '../session';

const fullInclude = {
  rows: { orderBy: { rowNo: 'asc' } },
  params: true,
  snapshot: true,
  result: true,
  conditions: { orderBy: { sortNo: 'asc' } },
} satisfies Prisma.EstimateInclude;

type FullEstimate = Prisma.EstimateGetPayload<{ include: typeof fullInclude }>;

const formatOf = (e: { format: string }): EstimateFormat => (e.format === 'manual' ? 'manual' : 'standard');

/** 見積の形式は作成時に決まり、以後は変えない。手入力用では使わない項目を既定値にそろえる */
function withFormat(input: EstimateInput, format: EstimateFormat): EstimateInput {
  if (format === 'standard') return { ...input, format, manual: undefined };
  const quantityParams = Object.fromEntries(QUANTITY_PARAMS.map((k) => [k, input.params[k]]));
  return { ...input, format, params: { ...DEFAULT_PARAMS, ...quantityParams } };
}

/** METHOD_1 を持つ前に作った手入力用の下書き・版には、見積の METHOD_1 を補う */
const fillMethod1 = (input: EstimateInput, e: { format: string; method1Name: string }): EstimateInput =>
  e.format === 'manual' && input.basic.method1Name === undefined ? { ...input, basic: { ...input.basic, method1Name: e.method1Name } } : input;

const dateOnly = (iso: string) => new Date(`${iso}T00:00:00Z`);
const isoOf = (d: Date) => d.toISOString().slice(0, 10);
const nOrNull = (v: unknown) => (v === null || v === undefined ? null : Number(v));
const decStr = (v: number | null) => (v === null ? null : String(v));

export function toInput(e: FullEstimate): EstimateInput {
  const p = e.params;
  if (!p) throw new HttpError(500, '見積条件が見つかりません');
  const params: EstimateParams = {
    soilRatio: Number(p.soilRatio),
    lossRatio: Number(p.lossRatio),
    wcRatio: Number(p.wcRatio),
    improveDays: Number(p.improveDays),
    setupDays: Number(p.setupDays),
    testPileDays: Number(p.testPileDays),
    removalDays: Number(p.removalDays),
    machineCode: p.machineCode as EstimateParams['machineCode'],
    bhCode: p.bhCode as EstimateParams['bhCode'],
    test1Code: p.test1Code as EstimateParams['test1Code'],
    test2Code: p.test2Code as EstimateParams['test2Code'],
    cementType: p.cementType,
    siloCount: p.siloCount,
    transportCount: p.transportCount,
    setupCount: p.setupCount,
    bhCount: p.bhCount,
    sampleCount: p.sampleCount,
    sampleNote: p.sampleNote,
    test1Count: p.test1Count,
    test2Count: p.test2Count,
    ucsCount: p.ucsCount,
    resistCount: p.resistCount,
    overheadRate: Number(p.overheadRate),
    gtNet: Number(p.gtNet),
    gtRate: Number(p.gtRate),
    endoRate: Number(p.endoRate),
    agreedRate: Number(p.agreedRate),
    cementSubmitPrice: Number(p.cementSubmitPrice),
  };
  const format = formatOf(e);
  return {
    format,
    ...(format === 'manual' ? { manual: (e.manualJson as unknown as ManualInput | null) ?? { lines: [], discount: 0 } } : {}),
    basic: {
      status: e.status as EstimateInput['basic']['status'],
      costAddressee: e.costAddressee,
      customerName: e.customerName,
      submitDate: isoOf(e.submitDate),
      projectName: e.projectName,
      projectSite: e.projectSite,
      paymentTerms: e.paymentTerms,
      validity: e.validity,
      methodName: e.methodName,
      ...(format === 'manual' ? { method1Name: e.method1Name } : {}),
      costPerson: e.costPerson,
      submitPerson: e.submitPerson,
    },
    rows: e.rows.map((r) => ({
      location: r.location,
      diameterMm: r.diameterMm,
      piles: r.piles,
      drillLenM: nOrNull(r.drillLenM),
      improveLenM: nOrNull(r.improveLenM),
      additiveKgM3: r.additiveKgM3,
      note: r.note,
    })),
    params,
    conditions: e.conditions.map((c) => c.text),
    costSheet: Array.isArray(e.costSheet) ? (e.costSheet as unknown as CostSheetColumn[]) : [],
  };
}

function basicData(input: EstimateInput) {
  const b = input.basic;
  return {
    status: b.status,
    costAddressee: b.costAddressee,
    customerName: b.customerName,
    submitDate: dateOnly(b.submitDate),
    projectName: b.projectName,
    projectSite: b.projectSite,
    paymentTerms: b.paymentTerms,
    validity: b.validity,
    methodName: input.format === 'manual' ? b.methodName ?? '' : b.methodName || OPTIONS.methodName[0],
    method1Name: input.format === 'manual' ? b.method1Name ?? '' : '',
    manualJson: input.manual ? (input.manual as unknown as Prisma.InputJsonValue) : Prisma.DbNull,
    costPerson: b.costPerson ?? '',
    submitPerson: b.submitPerson ?? '',
    costSheet: (input.costSheet ?? []) as unknown as Prisma.InputJsonValue,
  };
}

function paramsData(p: EstimateParams) {
  return {
    ...p,
    soilRatio: String(p.soilRatio),
    lossRatio: String(p.lossRatio),
    wcRatio: String(p.wcRatio),
    improveDays: String(p.improveDays),
    setupDays: String(p.setupDays),
    testPileDays: String(p.testPileDays),
    removalDays: String(p.removalDays),
    overheadRate: String(p.overheadRate),
    gtNet: String(p.gtNet),
    gtRate: String(p.gtRate),
    endoRate: String(p.endoRate),
    agreedRate: String(p.agreedRate),
    cementSubmitPrice: String(p.cementSubmitPrice),
  };
}

function resultData(r: CalcResult) {
  return {
    resultJson: r as unknown as Prisma.InputJsonValue,
    costTotal: String(r.cost.total),
    submitTotal: String(r.submit.total),
    endoNet: String(r.profit.endoNet),
    profit: String(r.profit.profit),
    finalProfit: String(r.profit.finalProfit),
  };
}

/** 入力チェック → サーバー側で再計算（保存値はこちらを正とする） */
function validateAndCalc(input: EstimateInput, master: MasterSnapshot): CalcResult {
  const errors = validateInput(input, master);
  if (Object.keys(errors).length) throw new HttpError(400, '入力内容に誤りがあります', { fieldErrors: errors });
  return syncCementSubmit(input, calculate(input, master));
}

/** 固化材 提出単価は計算で決まる（原価＋4,000円）。保存する入力値も計算結果にそろえる */
function syncCementSubmit(input: EstimateInput, result: CalcResult): CalcResult {
  const l = result.submit.lines.find((x) => x.key === 'CEMENT');
  if (l) input.params.cementSubmitPrice = l.unitPrice;
  return result;
}

/** 子テーブル（明細・条件・計算結果・単価）を入れ替え、版履歴に1行追加 */
async function writeChildren(
  tx: Prisma.TransactionClient,
  id: number,
  version: number,
  input: EstimateInput,
  master: MasterSnapshot,
  result: CalcResult,
  userId: number,
) {
  await tx.estimateQuantityRow.deleteMany({ where: { estimateId: id } });
  await tx.estimateQuantityRow.createMany({
    data: input.rows.map((r, i) => ({
      estimateId: id,
      rowNo: i + 1,
      location: r.location,
      diameterMm: r.diameterMm,
      piles: r.piles,
      drillLenM: decStr(r.drillLenM),
      improveLenM: decStr(r.improveLenM),
      additiveKgM3: r.additiveKgM3,
      note: r.note,
    })),
  });
  await tx.estimateParams.upsert({
    where: { estimateId: id },
    create: { estimateId: id, ...paramsData(input.params) },
    update: paramsData(input.params),
  });
  await tx.estimateCondition.deleteMany({ where: { estimateId: id } });
  await tx.estimateCondition.createMany({
    data: input.conditions.map((text, i) => ({ estimateId: id, sortNo: i + 1, text })),
  });
  const masterJson = master as unknown as Prisma.InputJsonValue;
  await tx.estimatePriceSnapshot.upsert({ where: { estimateId: id }, create: { estimateId: id, masterJson }, update: { masterJson } });
  await tx.estimateResult.upsert({ where: { estimateId: id }, create: { estimateId: id, ...resultData(result) }, update: resultData(result) });
  await tx.estimateVersion.create({
    data: {
      estimateId: id,
      version,
      snapshotJson: { input, master, result } as unknown as Prisma.InputJsonValue,
      submitTotal: String(result.submit.total),
      savedBy: userId,
    },
  });
}

async function nextEstimateNo(tx: Prisma.TransactionClient): Promise<string> {
  const prefix = `UC-${new Date().getFullYear()}-`;
  const last = await tx.estimate.findFirst({
    where: { estimateNo: { startsWith: prefix } },
    orderBy: { estimateNo: 'desc' },
    select: { estimateNo: true },
  });
  const seq = last ? Number(last.estimateNo.slice(prefix.length)) + 1 : 1;
  return `${prefix}${String(seq).padStart(4, '0')}`;
}

/** 新規作成（入力チェックは保存時に行う。新規時は空欄が多いため） */
export async function createEstimate(user: SessionPayload, raw: EstimateInput, master?: MasterSnapshot): Promise<number> {
  const format: EstimateFormat = raw.format ?? 'standard';
  const input = withFormat(raw, format);
  const m = master ?? (await loadMasterSnapshot(format));
  const result = syncCementSubmit(input, calculate(input, m));
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await prisma.$transaction(async (tx) => {
        const e = await tx.estimate.create({
          data: { ...basicData(input), format, estimateNo: await nextEstimateNo(tx), version: 1, createdBy: user.uid, updatedBy: user.uid },
        });
        await writeChildren(tx, e.id, 1, input, m, result, user.uid);
        return e.id;
      });
    } catch (err) {
      // 見積番号の同時採番による一意制約違反は採番し直す
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002' && attempt < 2) continue;
      throw err;
    }
  }
  throw new HttpError(500, '見積番号を採番できませんでした');
}

export async function loadFull(id: number): Promise<FullEstimate> {
  const e = await prisma.estimate.findFirst({ where: { id, deletedAt: null }, include: fullInclude });
  if (!e) throw new HttpError(404, '見積が見つかりません');
  return e;
}

export async function getEstimateDto(id: number, user: SessionPayload): Promise<EstimateDto> {
  const e = await loadFull(id);
  const master = e.snapshot!.masterJson as unknown as MasterSnapshot;
  const result = e.result!.resultJson as unknown as CalcResult;
  const updater = await prisma.user.findUnique({ where: { id: e.updatedBy }, select: { name: true } });
  const internal = canSeeInternal(user.role);
  const input = toInput(e);
  return {
    id: e.id,
    estimateNo: e.estimateNo,
    version: e.version,
    updatedAt: e.updatedAt.toISOString(),
    updatedByName: updater?.name ?? '',
    internal,
    input: internal ? input : redactInput(input),
    master: internal ? master : null,
    result: internal ? result : redactResult(result),
    draft:
      internal && e.draftJson && e.draftSavedAt
        ? { input: fillMethod1(e.draftJson as unknown as EstimateInput, e), savedAt: e.draftSavedAt.toISOString() }
        : null,
  };
}

/** 保存。画面の版番号がDBと違えば 409（楽観ロック） */
export async function saveEstimate(
  id: number,
  user: SessionPayload,
  raw: EstimateInput,
  baseVersion: number,
  opts: { refreshMaster?: boolean; master?: MasterSnapshot } = {},
): Promise<{ version: number; result: CalcResult }> {
  const cur = await loadFull(id);
  if (cur.version !== baseVersion) {
    throw new HttpError(409, '他の人が更新しました。最新の内容を読み込み直してください', { currentVersion: cur.version });
  }
  const input = withFormat(fillMethod1(raw, cur), formatOf(cur));
  const master =
    opts.master ?? (opts.refreshMaster ? await loadMasterSnapshot(formatOf(cur)) : (cur.snapshot!.masterJson as unknown as MasterSnapshot));
  // 手入力用で見積条件が空のまま「最新のマスタで保存」したときは、初期文を入れる
  if (opts.refreshMaster && input.format === 'manual' && !input.conditions.some((t) => t.trim()))
    input.conditions = [...conditionsOf(master, input.basic)];
  const result = validateAndCalc(input, master);
  const version = baseVersion + 1;
  await prisma.$transaction(async (tx) => {
    const upd = await tx.estimate.updateMany({
      where: { id, version: baseVersion, deletedAt: null },
      data: { ...basicData(input), version, updatedBy: user.uid, draftJson: Prisma.DbNull, draftSavedAt: null },
    });
    if (upd.count === 0) {
      throw new HttpError(409, '他の人が更新しました。最新の内容を読み込み直してください');
    }
    await writeChildren(tx, id, version, input, master, result, user.uid);
  });
  return { version, result };
}

/** 30秒ごとの下書き自動保存（版は増やさない） */
export async function saveDraft(id: number, input: EstimateInput) {
  await loadFull(id);
  await prisma.estimate.update({
    where: { id },
    data: { draftJson: input as unknown as Prisma.InputJsonValue, draftSavedAt: new Date() },
  });
}

/** 複製：入力値をコピーし、単価は最新マスタで取り直す。見積番号は新規採番 */
export async function copyEstimate(id: number, user: SessionPayload): Promise<number> {
  const e = await loadFull(id);
  const input = toInput(e);
  input.basic.status = '下書き';
  return createEstimate(user, input);
}

export async function deleteEstimate(id: number, hard: boolean) {
  await loadFull(id);
  if (hard) await prisma.estimate.delete({ where: { id } });
  else await prisma.estimate.update({ where: { id }, data: { deletedAt: new Date() } });
}

export async function listVersions(id: number) {
  await loadFull(id);
  const vs = await prisma.estimateVersion.findMany({
    where: { estimateId: id },
    orderBy: { version: 'desc' },
    select: { version: true, savedAt: true, savedBy: true, submitTotal: true },
  });
  const users = await prisma.user.findMany({ where: { id: { in: [...new Set(vs.map((v) => v.savedBy))] } } });
  const nameOf = new Map(users.map((u) => [u.id, u.name]));
  return vs.map((v) => ({
    version: v.version,
    savedAt: v.savedAt.toISOString(),
    savedBy: nameOf.get(v.savedBy) ?? '',
    submitTotal: Number(v.submitTotal),
  }));
}

export interface VersionSnapshot {
  input: EstimateInput;
  master: MasterSnapshot;
  result: CalcResult;
}

export async function getVersion(id: number, version: number): Promise<VersionSnapshot> {
  const v = await prisma.estimateVersion.findUnique({ where: { estimateId_version: { estimateId: id, version } } });
  if (!v) throw new HttpError(404, '指定の版が見つかりません');
  return v.snapshotJson as unknown as VersionSnapshot;
}

/** 過去版の復元（新しい版として保存） */
export async function restoreVersion(id: number, version: number, user: SessionPayload, baseVersion: number) {
  const snap = await getVersion(id, version);
  return saveEstimate(id, user, snap.input, baseVersion, { master: snap.master });
}

export interface ListFilter {
  q?: string;
  status?: string;
  from?: string;
  to?: string;
}

export async function listEstimates(f: ListFilter) {
  const where: Prisma.EstimateWhereInput = { deletedAt: null };
  if (f.q) {
    where.OR = [
      { projectName: { contains: f.q, mode: 'insensitive' } },
      { customerName: { contains: f.q, mode: 'insensitive' } },
      { estimateNo: { contains: f.q, mode: 'insensitive' } },
      { methodName: { contains: f.q, mode: 'insensitive' } },
      { method1Name: { contains: f.q, mode: 'insensitive' } },
      // GT⇔ES見積形式の工法説明1は固定で DB に持たないので、一覧の表示に合わせて探す
      ...(STANDARD_METHOD1.includes(f.q) ? [{ format: 'standard' }] : []),
    ];
  }
  if (f.status) where.status = f.status;
  if (f.from || f.to) {
    where.submitDate = {
      ...(f.from ? { gte: dateOnly(f.from) } : {}),
      ...(f.to ? { lte: dateOnly(f.to) } : {}),
    };
  }
  const rows = await prisma.estimate.findMany({
    where,
    orderBy: { updatedAt: 'desc' },
    take: 500,
  });
  const users = await prisma.user.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.updatedBy))] } } });
  const nameOf = new Map(users.map((u) => [u.id, u.name]));
  return rows.map((r) => ({
    id: r.id,
    estimateNo: r.estimateNo,
    format: formatOf(r),
    projectName: r.projectName,
    method1Name: formatOf(r) === 'manual' ? r.method1Name : STANDARD_METHOD1,
    methodName: r.methodName,
    customerName: r.customerName,
    submitDate: isoOf(r.submitDate),
    status: r.status,
    updatedBy: nameOf.get(r.updatedBy) ?? '',
    updatedAt: r.updatedAt.toISOString(),
  }));
}

/** 客先名・工事名の入力候補（過去入力） */
export async function suggestions() {
  const [c, p] = await Promise.all([
    prisma.estimate.findMany({ where: { deletedAt: null }, distinct: ['customerName'], select: { customerName: true }, take: 200 }),
    prisma.estimate.findMany({ where: { deletedAt: null }, distinct: ['projectName'], select: { projectName: true }, take: 200 }),
  ]);
  return {
    customerNames: c.map((x) => x.customerName).filter(Boolean),
    projectNames: p.map((x) => x.projectName).filter(Boolean),
  };
}
