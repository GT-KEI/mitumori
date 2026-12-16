// 手入力用の見積（一般見積書ひな形.xlsx）の計算
import { D, floor, num, type Dec } from './decimal';
import type { CalcResult, ManualInput, ManualLineInput, ManualLineKind, ManualResult } from './types';

/** 内訳明細書は1ページ15行、最大3ページ */
export const MANUAL_PAGE_LINES = 15;
export const MAX_MANUAL_LINES = 45;

export const MANUAL_KINDS: Record<ManualLineKind, string> = {
  heading: '見出し',
  item: '明細',
  subtotal: '小計',
  running: '累計',
};

export const emptyManualLine = (kind: ManualLineKind = 'item', name = '', unit = '', qty: number | null = null): ManualLineInput => ({
  kind,
  name,
  spec: '',
  unit,
  qty,
  unitPrice: null,
  amount: null,
  remark: '',
});

/** 新規作成時の内訳の行数 */
export const DEFAULT_MANUAL_LINES = MANUAL_PAGE_LINES;

export const blankManualLines = (): ManualLineInput[] => Array.from({ length: DEFAULT_MANUAL_LINES }, () => emptyManualLine());

/** 新規作成時の内訳：マスタ「内訳明細書」の行。未登録なら空欄の明細行を並べる */
export function defaultManual(template: ManualLineInput[] = []): ManualInput {
  return { lines: template.length ? template.map((l) => ({ ...l })) : blankManualLines(), discount: 0 };
}

const isBlankLine = (l: ManualLineInput) =>
  l.kind === 'item' && ![l.name, l.spec, l.unit, l.remark].some((t) => t.trim()) && l.qty === null && l.unitPrice === null && l.amount === null;

/** 何も入力されていない内訳か */
export const isBlankManual = (lines: ManualLineInput[]) => lines.every(isBlankLine);

/** 内訳の中身が同じか（DBのJSONは項目の順が変わるので項目ごとに比べる） */
export function sameManualLines(a: ManualLineInput[], b: ManualLineInput[]): boolean {
  const keys = ['kind', 'name', 'spec', 'unit', 'qty', 'unitPrice', 'amount', 'remark'] as const;
  return a.length === b.length && a.every((l, i) => keys.every((k) => l[k] === b[i][k]));
}

/** 帳票に出す行：末尾に残った空欄の明細は省く（途中の空行は入力どおりに出す） */
export function printedLines(m: ManualInput | undefined): ManualLineInput[] {
  const lines = m?.lines ?? [];
  let end = lines.length;
  while (end > 0 && isBlankLine(lines[end - 1])) end--;
  return lines.slice(0, end);
}

/**
 * 帳票のページごとの行。どのページも必ず15行にする（足りない分は空欄の明細。内訳が空でも1ページ）。
 * k ページ目の i 行目は、入力の k×15＋i 行目
 */
export function manualPages(m: ManualInput | undefined): ManualLineInput[][] {
  const lines = printedLines(m);
  const pages = Math.max(1, Math.ceil(lines.length / MANUAL_PAGE_LINES));
  return Array.from({ length: pages }, (_, k) =>
    Array.from({ length: MANUAL_PAGE_LINES }, (_, i) => lines[k * MANUAL_PAGE_LINES + i] ?? emptyManualLine()),
  );
}

/** 明細の金額＝INT(数量×単価)。単価が空なら直接入力の金額。どちらも無ければ null */
function itemAmount(l: ManualLineInput): Dec | null {
  if (l.unitPrice !== null) return l.qty === null ? null : floor(D(l.qty).mul(D(l.unitPrice)));
  return l.amount === null ? null : D(l.amount);
}

export function calcManual(m: ManualInput): ManualResult {
  let section = D(0); // 直前の小計より後
  let all = D(0);
  const lines = m.lines.map((l) => {
    if (l.kind === 'heading') return { kind: l.kind, amount: null };
    if (l.kind === 'running') return { kind: l.kind, amount: num(all) };
    if (l.kind === 'subtotal') {
      const amount = num(section);
      section = D(0);
      return { kind: l.kind, amount };
    }
    const a = itemAmount(l);
    section = section.plus(a ?? 0);
    all = all.plus(a ?? 0);
    return { kind: l.kind, amount: a === null ? null : num(a) };
  });
  return { lines, detailTotal: num(all), discount: m.discount, total: num(all.plus(D(m.discount))) };
}

/** calculate() の結果の形にする（一覧・版履歴は submit.total を御見積金額として使う） */
export function manualCalcResult(input: ManualInput | undefined): CalcResult {
  const src = input ?? { lines: [], discount: 0 };
  const manual = calcManual(src);
  const warnings: string[] = [];
  const blank = src.lines.filter((l, i) => l.kind === 'item' && l.qty !== null && manual.lines[i].amount === null).length;
  if (blank) warnings.push(`数量があって金額が空の明細が ${blank} 行あります`);
  if (manual.total < 0) warnings.push('値引きが内訳合計を超えています');
  return {
    manual,
    quantity: {
      rows: [],
      soilVolumeTotal: 0,
      cementKgTotal: 0,
      residualSoil: 0,
      cementTon: 0,
      waterTotal: 0,
      waterPerDay: null,
      workDays: 0,
      byDiameter: [],
    },
    cost: { workDays: 0, lines: [], subtotal: 0, overhead: 0, adjustment: 0, total: 0 },
    submit: {
      coefficient: 0,
      listPrice: manual.total,
      lines: [],
      detailTotal: manual.detailTotal,
      remainder: 0,
      techFee: 0,
      overhead: 0,
      total: manual.total,
      cementRatio: 0,
      cementDiff: 0,
    },
    profit: { endoNet: 0, profit: 0, profitRate: 0, agreedAmount: 0, finalProfit: 0, finalProfitRate: 0 },
    warnings,
  };
}
