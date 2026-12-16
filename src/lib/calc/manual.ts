// 手入力用の見積（一般見積書ひな形.xlsx）の計算
import { D, floor, num, type Dec } from './decimal';
import type { CalcResult, ManualInput, ManualLineInput, ManualLineKind, ManualResult } from './types';

export const MAX_MANUAL_LINES = 100;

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

/** 新規作成時の内訳（ひな形「見積明細書」の項目。単価は空） */
export function defaultManual(): ManualInput {
  const L = emptyManualLine;
  return {
    lines: [
      L('heading', '【材料費】'),
      L('item'),
      L('item', '材料運搬費', '台'),
      L('subtotal', '【材料費合計】'),
      L('heading', '【工事費】'),
      L('item', '重機・資機材回送費', '式', 1),
      L('item', '重機組立・解体', '式', 1),
      L('item', '施工費', '日'),
      L('item', '機械損料', '日'),
      L('item', '溶接費', '箇所'),
      L('item', '現場管理費', '式', 1),
      L('subtotal', '【工事費合計】'),
      L('running', '【直接工事費合計】'),
      L('heading', '【間接費】'),
      L('item', '諸経費', '式', 1),
    ],
    discount: 0,
  };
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
  return { lines, detailTotal: num(all), discount: m.discount, total: num(all.minus(D(m.discount))) };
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
