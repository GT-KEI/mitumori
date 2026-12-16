import { z } from 'zod';
import { prisma } from './db';
import { HttpError } from './auth';
import type { Company, ManualMethod } from '../calc/types';
import { DEFAULT_MANUAL_METHODS, METHOD0_NAMES, OPTIONS, STANDARD_METHOD1 } from '../calc/defaults';
import { METHOD_NAME_MAX } from '../estimate/validate';

/** 工法表記マスタ（適用開始日なし）。見積は作成時の内容をスナップショットに持つので、変えても過去の見積は変わらない */
export interface Methods {
  /** METHOD_0：新規作成の既定の形式 */
  method0: string;
  /** GT⇔ES見積形式の METHOD_2（METHOD_1 は固定）。先頭が新規作成の既定 */
  standard: string[];
  /** 手入力用の METHOD_1 と、その下の METHOD_2。それぞれ先頭が新規作成の既定 */
  manual: ManualMethod[];
}

export async function getMethods(): Promise<Methods> {
  const [settings, rows] = await Promise.all([
    prisma.mMethodSetting.findMany(),
    prisma.mMethod.findMany({ orderBy: [{ sortNo: 'asc' }, { id: 'asc' }] }),
  ]);
  const manual: ManualMethod[] = [];
  const standard: string[] = [];
  for (const r of rows) {
    if (r.format === 'standard') {
      standard.push(r.methodName);
      continue;
    }
    const g = manual.find((x) => x.name === r.method1Name);
    if (g) g.methods.push(r.methodName);
    else manual.push({ name: r.method1Name, methods: [r.methodName] });
  }
  return {
    method0: settings.find((s) => s.code === 'METHOD_0')?.name === METHOD0_NAMES.manual ? METHOD0_NAMES.manual : METHOD0_NAMES.standard,
    standard: standard.length ? standard : [...OPTIONS.methodName],
    manual: manual.length ? manual : DEFAULT_MANUAL_METHODS,
  };
}

/** 計算・帳票は工法表記も会社情報と同じ形（コード＝METHOD_0〜2）で読む */
export function methodCompanies(m: Methods): Company[] {
  const of = (code: string, name: string): Company => ({ code, name, address: '', tel: '', fax: '' });
  return [of('METHOD_0', m.method0), of('METHOD_1', STANDARD_METHOD1), of('METHOD_2', m.standard[0])];
}

const nameSchema = z
  .string()
  .trim()
  .min(1, '名称が空欄の行があります')
  .max(METHOD_NAME_MAX, `名称は${METHOD_NAME_MAX}文字以内です`)
  .refine((s) => !/[\r\n]/.test(s), '名称に改行は使えません');
const rowSchema = z.object({ orig: z.string().nullable(), name: nameSchema });
/** orig＝画面を開いたときの名称（追加した行は null）。名称の修正を、追加・削除と区別するために使う */
const saveSchema = z.object({
  base: z.unknown(),
  method0: z.enum(OPTIONS.method0),
  standard: z.array(rowSchema).min(1, 'GT⇔ES見積形式の METHOD_2 を1つ以上登録してください'),
  manual: z
    .array(
      rowSchema.extend({
        methods: z.array(rowSchema).min(1, 'METHOD_1 の下に METHOD_2 を1つ以上登録してください'),
      }),
    )
    .min(1, '手入力の METHOD_1 を1つ以上登録してください'),
});

const hasDup = (xs: string[]) => new Set(xs).size !== xs.length;

/**
 * 一覧を丸ごと置き換える。名称を修正した工法は、登録済みの見積条件文・内訳明細書も新しい名称に移す。
 * 削除した工法の条件文・内訳は残し、同じ名称で登録し直すと使えるようにする
 */
export async function saveMethods(raw: unknown) {
  const parsed = saveSchema.safeParse(raw);
  if (!parsed.success) throw new HttpError(400, parsed.error.issues[0].message, { issues: parsed.error.issues });
  const { base, method0, standard, manual } = parsed.data;
  if (hasDup(standard.map((m) => m.name))) throw new HttpError(400, `${METHOD0_NAMES.standard}の METHOD_2 の名称が重複しています`);
  if (hasDup(manual.map((g) => g.name))) throw new HttpError(400, 'METHOD_1 の名称が重複しています');
  for (const g of manual)
    if (hasDup(g.methods.map((m) => m.name))) throw new HttpError(400, `「${g.name}」の METHOD_2 の名称が重複しています`);

  if (JSON.stringify(base) !== JSON.stringify(await getMethods()))
    throw new HttpError(409, '他の人が工法表記を更新しました。画面を開き直してください');

  // GT⇔ES見積形式は METHOD_1 が空の1グループとして、手入力と同じに扱う
  const groups = [
    { format: 'standard', orig: '' as string | null, name: '', methods: standard },
    ...manual.map((g) => ({ format: 'manual', ...g })),
  ];
  const moves = groups.flatMap((g) =>
    g.methods
      .filter((m) => g.orig !== null && m.orig !== null && (m.orig !== m.name || g.orig !== g.name))
      .map((m) => ({ format: g.format, from: { method1Name: g.orig!, methodName: m.orig! }, to: { method1Name: g.name, methodName: m.name } })),
  );

  await prisma.$transaction(async (tx) => {
    await tx.mMethodSetting.upsert({ where: { code: 'METHOD_0' }, create: { code: 'METHOD_0', name: method0 }, update: { name: method0 } });
    await tx.mMethod.deleteMany();
    await tx.mMethod.createMany({
      data: groups.flatMap((g) => g.methods.map((m) => ({ format: g.format, method1Name: g.name, methodName: m.name }))).map((x, i) => ({ ...x, sortNo: i + 1 })),
    });

    // 名称の入れ替え（A→B と B→A）でも混ざらないよう、いったん仮の名称に移してから新しい名称にする
    const tmp = (i: number) => ({ method1Name: `\n${i}`, methodName: '' });
    const moved: boolean[] = [];
    // 内訳明細書は手入力だけが持つ
    for (const [i, { format, from }] of moves.entries()) {
      const c = await tx.mConditionTemplate.updateMany({ where: { format, ...from }, data: tmp(i) });
      const l = format === 'manual' ? await tx.mManualLineTemplate.updateMany({ where: from, data: tmp(i) }) : { count: 0 };
      moved.push(c.count + l.count > 0);
    }
    for (const [i, { format, to }] of moves.entries()) {
      if (!moved[i]) continue;
      // 移す先に残っているのは、以前に削除した同じ名称の工法の内容だけ
      await tx.mConditionTemplate.deleteMany({ where: { format, ...to } });
      if (format === 'manual') await tx.mManualLineTemplate.deleteMany({ where: to });
      await tx.mConditionTemplate.updateMany({ where: { format, ...tmp(i) }, data: to });
      await tx.mManualLineTemplate.updateMany({ where: tmp(i), data: to });
    }
  });
  return { method0, standard, manual, renamed: moves };
}
