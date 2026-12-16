// 入力チェック。画面（項目ごとのエラー表示）とサーバー（保存時）で共用する
import { z } from 'zod';
import { MAX_ROWS, OPTIONS } from '../calc/defaults';
import type { EstimateInput, MasterSnapshot } from '../calc/types';
import { MAX_COST_COLUMNS } from '../calc/costSheet';
import { MAX_MANUAL_LINES } from '../calc/manual';

const str = z.string();
const reqStr = (label: string, max = 200) => z.string().trim().min(1, `${label}を入力してください`).max(max, `${label}は${max}文字以内`);
const int0 = z.number().int().min(0);
const numOrNull = z.number().nullable();
/** 日数：0以上、小数2桁まで */
const day = z
  .number()
  .min(0, '0以上で入力してください')
  .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, '小数2桁まで');
/** 原価計算の金額：円の整数（調整はマイナス可） */
const yenOrNull = z.number().int('円の整数で入力してください').nullable();

/** METHOD_1・METHOD_2 の名称の文字数（工法表記マスタと共用） */
export const METHOD_NAME_MAX = 100;

export const inputSchema = z.object({
  basic: z.object({
    status: z.enum(OPTIONS.status),
    costAddressee: reqStr('原価宛先'),
    customerName: reqStr('客先名'),
    submitDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, '提出日を入力してください'),
    projectName: reqStr('工事名', 100),
    projectSite: reqStr('工事場所', 100),
    paymentTerms: reqStr('支払条件'),
    validity: reqStr('見積有効期限'),
    // 工法の選択肢はマスタで変わる。一覧から消えた工法の見積も保存できるよう、一覧との照合はしない
    methodName: z.string().min(1, '工法説明2を選んでください').max(METHOD_NAME_MAX).optional(),
    costPerson: z.string().trim().max(50, '担当者名は50文字以内').optional(),
    submitPerson: z.string().trim().max(50, '担当者名は50文字以内').optional(),
  }),
  rows: z
    .array(
      z.object({
        location: str,
        diameterMm: z.number().int().nullable(),
        piles: numOrNull,
        drillLenM: numOrNull,
        improveLenM: numOrNull,
        additiveKgM3: numOrNull,
        note: str,
      }),
    )
    .max(MAX_ROWS, `明細は最大${MAX_ROWS}行です`),
  params: z.object({
    soilRatio: z.number().min(0),
    lossRatio: z.number().min(0),
    wcRatio: z.number().min(0),
    improveDays: day,
    setupDays: day,
    testPileDays: day,
    removalDays: day,
    machineCode: z.enum(OPTIONS.machine),
    bhCode: z.enum(OPTIONS.backhoe),
    test1Code: z.enum(OPTIONS.test1),
    test2Code: z.enum(OPTIONS.test2),
    cementType: z.string().min(1),
    siloCount: int0,
    transportCount: int0,
    setupCount: int0,
    bhCount: int0,
    sampleCount: int0,
    sampleNote: str,
    test1Count: int0,
    test2Count: int0,
    ucsCount: int0,
    resistCount: int0,
    overheadRate: z.number().min(0),
    gtNet: z.number().int('グランドテックNET は整数で入力してください').positive('グランドテックNET を入力してください'),
    gtRate: z.number().positive('グランドテック掛率は0より大きい値'),
    endoRate: z.number().positive(),
    agreedRate: z.number(),
    cementSubmitPrice: z.number().int().min(0),
  }),
  conditions: z.array(z.string()),
  costSheet: z
    .array(
      z.object({
        agreedDate: z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/, '日付の形式が不正です'),
        note: z.string().max(100, '記事は100文字以内').optional(),
        hokokuNet: yenOrNull,
        hokokuDailyRate: yenOrNull,
        hokokuDays: day.nullable(),
        cementTon: z
          .number()
          .min(0, '0以上で入力してください')
          .refine((v) => Math.abs(v * 1000 - Math.round(v * 1000)) < 1e-6, '小数3桁まで')
          .nullable(),
        cementPrice: yenOrNull,
        hokokuAdjust: yenOrNull,
        gtDailyRate: yenOrNull,
        gtDays: day.nullable(),
        gtAdjust: yenOrNull,
      }),
    )
    .max(MAX_COST_COLUMNS, `原価計算の列は最大${MAX_COST_COLUMNS}列です`)
    .optional(),
});

/** 手入力用の内訳1行（見積とマスタ「内訳明細書」で共用） */
export const manualLineSchema = z.object({
  kind: z.enum(['heading', 'item', 'subtotal', 'running']),
  name: z.string().max(100, '名称は100文字以内'),
  spec: z.string().max(100, '仕様は100文字以内'),
  unit: z.string().max(10, '単位は10文字以内'),
  qty: z
    .number()
    .refine((v) => Math.abs(v * 1000 - Math.round(v * 1000)) < 1e-6, '小数3桁まで')
    .nullable(),
  unitPrice: yenOrNull,
  amount: yenOrNull,
  remark: z.string().max(100, '備考は100文字以内'),
});

const reqMethod = (label: string) =>
  z.string({ required_error: `${label}を選んでください` }).min(1, `${label}を選んでください`).max(METHOD_NAME_MAX);

/** 手入力用（一般見積書ひな形）の入力 */
const manualSchema = z.object({
  basic: inputSchema.shape.basic.extend({
    costAddressee: str, // 手入力用では使わない
    method1Name: reqMethod('工法説明1'),
    methodName: reqMethod('工法説明2'),
  }),
  manual: z.object({
    lines: z
      .array(manualLineSchema)
      .max(MAX_MANUAL_LINES, `内訳は最大${MAX_MANUAL_LINES}行です`),
    discount: z.number().int('円の整数で入力してください').max(0, '値引きはマイナスで入力してください'),
  }),
  // 数量算定は任意。params は集計条件だけを使う
  rows: inputSchema.shape.rows,
  params: inputSchema.shape.params.pick({
    soilRatio: true,
    lossRatio: true,
    wcRatio: true,
    improveDays: true,
    setupDays: true,
    testPileDays: true,
    removalDays: true,
  }),
  conditions: z.array(z.string()),
  costSheet: inputSchema.shape.costSheet,
});

/** エラーの場所（例 "rows.2.piles"）→ メッセージ */
export type FieldErrors = Record<string, string>;

const dec3 = (v: number) => Math.abs(v * 1000 - Math.round(v * 1000)) < 1e-6;

function schemaErrors(schema: z.ZodTypeAny, input: EstimateInput): FieldErrors {
  const errors: FieldErrors = {};
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    for (const i of parsed.error.issues) {
      const key = i.path.join('.');
      if (!errors[key]) errors[key] = i.message;
    }
  }
  return errors;
}

function validateManual(input: EstimateInput, master: MasterSnapshot): FieldErrors {
  const errors = schemaErrors(manualSchema, input);
  checkRows(errors, input, master);
  const lines = input.manual?.lines ?? [];
  lines.forEach((l, i) => {
    if (l.kind === 'item' && l.unitPrice !== null && l.qty === null) errors[`manual.lines.${i}.qty`] ??= '数量を入力してください';
  });
  if (!lines.some((l) => l.kind === 'item' && (l.unitPrice !== null || l.amount !== null)))
    errors['manual.lines'] ??= '内訳に金額のある明細を1行以上入力してください';
  return errors;
}

/** 数量算定明細（φ を選んだ行だけ） */
function checkRows(errors: FieldErrors, input: EstimateInput, master: MasterSnapshot) {
  const diameters = new Set(master.unitPrices.map((u) => u.diameterMm));
  input.rows.forEach((r, idx) => {
    const k = (f: string) => `rows.${idx}.${f}`;
    if (r.diameterMm === null) return; // φ が空の行は計算・帳票の対象外
    if (!diameters.has(r.diameterMm)) errors[k('diameterMm')] = '施工単価マスタにない径です';
    if (r.piles === null || !Number.isInteger(r.piles) || r.piles < 1) errors[k('piles')] = '本数は1以上の整数';
    if (r.improveLenM === null || r.improveLenM <= 0) errors[k('improveLenM')] = '改良長は0より大';
    else if (!dec3(r.improveLenM)) errors[k('improveLenM')] = '小数3桁まで';
    if (r.drillLenM === null) errors[k('drillLenM')] = '削孔長を入力してください';
    else if (!dec3(r.drillLenM)) errors[k('drillLenM')] = '小数3桁まで';
    else if (r.improveLenM !== null && r.drillLenM < r.improveLenM) errors[k('drillLenM')] = '削孔長は改良長以上';
    if (r.additiveKgM3 === null || !Number.isInteger(r.additiveKgM3) || r.additiveKgM3 < 0)
      errors[k('additiveKgM3')] = '添加量は0以上の整数';
  });
}

export function validateInput(input: EstimateInput, master: MasterSnapshot): FieldErrors {
  if (input.format === 'manual') return validateManual(input, master);
  const errors = schemaErrors(inputSchema, input);
  checkRows(errors, input, master);
  if (!input.rows.some((r) => r.diameterMm !== null)) errors['rows'] = '数量算定明細を1行以上入力してください';
  return errors;
}
