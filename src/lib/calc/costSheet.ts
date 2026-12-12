// 原価計算（「報国⇔GT 原価.xlsx」）。見積の金額計算とは独立した社内用の集計。
// 1列＝1回の取決め。金額は円。Excel の行番号はコメントに記す。
import { D, floor, num, sum, type Dec } from './decimal';
import type { CostSheetColumn } from './types';

/** 列の最大数 */
export const MAX_COST_COLUMNS = 10;
/** GT分 ＝ INT(GI/日 単価 × 施工日数 × 1.6) の係数 */
export const GT_FACTOR = '1.6';
/** 新しい列の固化材単価の初期値（Excel の 1.85 万円/t） */
export const DEFAULT_CEMENT_PRICE = 18500;

export function emptyCostColumn(): CostSheetColumn {
  return {
    agreedDate: '',
    hokokuNet: null,
    hokokuDailyRate: null,
    hokokuDays: null,
    cementTon: null,
    cementPrice: DEFAULT_CEMENT_PRICE,
    hokokuAdjust: null,
    gtDailyRate: null,
    gtDays: null,
    gtAdjust: null,
    esAmount: null,
  };
}

/** 計算結果の1列（合計列も同じ形） */
export interface CostSheetValues {
  hokokuNet: number; // 3
  cementTon: number; // 6
  gtReturn: number; // 8 GT戻し分
  hokokuDone: number; // 9 外注先実施計
  cementAmount: number; // 11 内)固化材分
  hokokuProfit: number; // 12 外注先利益
  perDay: number | null; // 13 一日当り（GT の施工日数で割る。0日なら null）
  hokokuAdjust: number; // 14
  hokokuRun: number; // 16 外注先実行
  gtDays: number; // 19
  gtAmount: number; // 20 GT分
  gtAdjust: number; // 22
  gtRun: number; // 24 GT実行
  esAmount: number; // 26 ES分
  total: number; // 28 計
}

export interface CostSheetResult {
  columns: CostSheetValues[];
  total: CostSheetValues; // I列
}

type DecValues = { [K in keyof CostSheetValues]: K extends 'perDay' ? Dec | null : Dec };

function calcColumn(c: CostSheetColumn): DecValues {
  const hokokuNet = D(c.hokokuNet);
  const gtReturn = D(c.hokokuDailyRate).mul(D(c.hokokuDays)); // C8 = C4*C5
  const hokokuDone = hokokuNet.minus(gtReturn); // C9 = C3-C8
  const cementAmount = D(c.cementTon).mul(D(c.cementPrice)); // C11 = C6*C7
  const hokokuProfit = hokokuDone.minus(cementAmount); // C12 = C9-C11
  const gtDays = D(c.gtDays);
  const perDay = gtDays.isZero() ? null : hokokuProfit.div(gtDays); // C13 = C12/C19
  const hokokuAdjust = D(c.hokokuAdjust);
  const hokokuRun = hokokuDone.plus(hokokuAdjust); // C16 = C9+C14
  const gtAmount = floor(D(c.gtDailyRate).mul(gtDays).mul(D(GT_FACTOR))); // C20 = INT(C18*C19*1.6)
  const gtAdjust = D(c.gtAdjust);
  const gtRun = gtAmount.plus(gtAdjust); // C24 = SUM(C20:C22)
  const esAmount = D(c.esAmount);
  const total = hokokuRun.plus(gtRun).plus(esAmount); // C28 = C16+C24+C26
  return {
    hokokuNet,
    cementTon: D(c.cementTon),
    gtReturn,
    hokokuDone,
    cementAmount,
    hokokuProfit,
    perDay,
    hokokuAdjust,
    hokokuRun,
    gtDays,
    gtAmount,
    gtAdjust,
    gtRun,
    esAmount,
    total,
  };
}

function toNumbers(v: DecValues): CostSheetValues {
  const out = {} as Record<string, number | null>;
  for (const [k, x] of Object.entries(v)) out[k] = x === null ? null : num(x as Dec);
  return out as unknown as CostSheetValues;
}

export function calcCostSheet(cols: CostSheetColumn[] | undefined): CostSheetResult {
  const ds = (cols ?? []).map(calcColumn);
  const s = (k: Exclude<keyof CostSheetValues, 'perDay'>) => sum(ds.map((d) => d[k]));
  const t: DecValues = {
    hokokuNet: s('hokokuNet'),
    cementTon: s('cementTon'),
    gtReturn: s('gtReturn'),
    hokokuDone: s('hokokuDone'),
    cementAmount: s('cementAmount'),
    hokokuProfit: s('hokokuProfit'),
    perDay: null,
    hokokuAdjust: s('hokokuAdjust'),
    hokokuRun: s('hokokuRun'),
    gtDays: s('gtDays'),
    gtAmount: s('gtAmount'),
    gtAdjust: s('gtAdjust'),
    gtRun: s('gtRun'),
    esAmount: s('esAmount'),
    total: s('total'),
  };
  t.perDay = t.gtDays.isZero() ? null : t.hokokuProfit.div(t.gtDays); // I13 = I12/I19
  return { columns: ds.map(toNumbers), total: toNumbers(t) };
}

/** 画面・帳票の行の並び（Excel の行順）。input＝入力欄、value＝計算値（合計列もこの値） */
export interface CostSheetRowDef {
  label: string;
  section?: string; // この行の前に見出しを入れる
  input?: keyof CostSheetColumn;
  value?: keyof CostSheetValues;
  digits?: number; // 小数桁（既定 0＝円）
  unit?: string;
  strong?: boolean;
}

export const COST_SHEET_ROWS: CostSheetRowDef[] = [
  { label: '確認日付', input: 'agreedDate' },
  { section: '外注先', label: '外注先NET', input: 'hokokuNet', value: 'hokokuNet', unit: '円' },
  { label: 'GI/日 単価', input: 'hokokuDailyRate', unit: '円' },
  { label: '施工日数', input: 'hokokuDays', digits: 2, unit: '日' },
  { label: '固化材ｔ数', input: 'cementTon', value: 'cementTon', digits: 3, unit: 't' },
  { label: '固化材単価', input: 'cementPrice', unit: '円/t' },
  { label: 'グランドテック戻し分', value: 'gtReturn', unit: '円' },
  { label: '外注先実施計', value: 'hokokuDone', unit: '円' },
  { label: '内)固化材分', value: 'cementAmount', unit: '円' },
  { label: '外注先利益', value: 'hokokuProfit', unit: '円' },
  { label: '一日当り', value: 'perDay', unit: '円' },
  { label: '外注先調整', input: 'hokokuAdjust', value: 'hokokuAdjust', unit: '円' },
  { label: '外注先実行', value: 'hokokuRun', unit: '円', strong: true },
  { section: 'グランドテック', label: 'GI/日 単価', input: 'gtDailyRate', unit: '円' },
  { label: '施工日数', input: 'gtDays', value: 'gtDays', digits: 2, unit: '日' },
  { label: 'グランドテック分', value: 'gtAmount', unit: '円' },
  { label: 'グランドテック調整', input: 'gtAdjust', value: 'gtAdjust', unit: '円' },
  { label: 'グランドテック実行', value: 'gtRun', unit: '円', strong: true },
  { section: 'ES', label: 'ES分', input: 'esAmount', value: 'esAmount', unit: '円' },
  { section: '合計', label: '計', value: 'total', unit: '円', strong: true },
];
