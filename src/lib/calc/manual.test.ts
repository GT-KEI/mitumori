import { describe, expect, it } from 'vitest';
import { calculate } from './index';
import { calcManual, defaultManual, emptyManualLine, printedLines } from './manual';
import { DEFAULT_MASTER, defaultInput } from './defaults';
import { validateInput } from '../estimate/validate';
import type { ManualInput, ManualLineInput } from './types';

const item = (name: string, qty: number | null, unit: string, unitPrice: number | null, amount: number | null = null): ManualLineInput => ({
  ...emptyManualLine('item', name, unit, qty),
  unitPrice,
  amount,
});

/** 一般見積書ひな形.xlsx「見積明細書」と同じ入力 */
const hinagata: ManualInput = {
  lines: [
    emptyManualLine('heading', '礎オメガ工法'),
    emptyManualLine('heading', '【材料費】'),
    emptyManualLine('heading', 'H=5629  P1(HU590) φ267.4  t 7.001-12'),
    item('（下杭6.0ｍ 中杭3.0ｍ上杭5.0ｍ）', 18, '本', 550000),
    item('（下杭6.0ｍ 中杭3.0ｍ上杭5.0ｍ）', 15, '本', 550000),
    emptyManualLine('heading'),
    item('材料運搬費', 7, '台', 130000),
    emptyManualLine('subtotal', '【材料費合計】'),
    emptyManualLine('heading', '【工事費】'),
    item('重機・資機材回送費', 1, '式', 1040000),
    item('重機組立・解体', 1, '式', 260000),
    item('施工費', 8, '日', 455000),
    item('機械損料', 8, '日', 91000),
    item('溶接費', 66, '箇所', 3250),
    item('現場管理費', 1, '式', 260000),
    emptyManualLine('subtotal', '【工事費合計】'),
    emptyManualLine('running', '【直接工事費合計】'),
    emptyManualLine('heading', '【間接費】'),
    item('諸経費', 1, '式', null, 5072500), // 単価は空で金額を直接入力
  ],
  discount: -1275000,
};

describe('手入力用の見積（一般見積書ひな形）', () => {
  it('ひな形と同じ合計になる', () => {
    const r = calcManual(hinagata);
    expect(r.lines[3].amount).toBe(9900000); // N6
    expect(r.lines[7].amount).toBe(19060000); // N11 材料費合計
    expect(r.lines[15].amount).toBe(6142500); // N19 工事費合計
    expect(r.lines[16].amount).toBe(25202500); // N20 直接工事費合計
    expect(r.detailTotal).toBe(30275000); // N23
    expect(r.total).toBe(29000000); // 見積書 I25
  });

  it('calculate() は御見積金額を submit.total に入れる', () => {
    const input = { ...defaultInput(DEFAULT_MASTER, '2026-12-16', 'manual'), manual: hinagata };
    const r = calculate(input, DEFAULT_MASTER);
    expect(r.submit.total).toBe(29000000);
    expect(r.submit.listPrice).toBe(29000000);
    expect(r.cost.total).toBe(0);
    expect(r.warnings).toEqual([]);
  });

  it('金額は円未満切り捨て。単価があれば直接入力の金額は使わない', () => {
    const r = calcManual({ lines: [item('a', 1.5, 'm', 333, 9999), item('b', null, '', 100)], discount: 0 });
    expect(r.lines[0].amount).toBe(499); // INT(499.5)
    expect(r.lines[1].amount).toBeNull();
    expect(r.total).toBe(499);
  });

  it('新規作成時は空欄の明細15行。帳票は末尾の空欄の行だけ省く', () => {
    const m = defaultManual();
    expect(m.lines).toEqual(Array.from({ length: 15 }, () => emptyManualLine('item')));
    expect(printedLines(m)).toEqual([]);
    m.lines[0].name = 'a';
    m.lines[2].amount = 100; // 1行あけて入力
    expect(printedLines(m)).toHaveLength(3);
  });

  it('入力チェック：工法・原価宛先・数量算定が無くても保存でき、明細の誤りは場所を返す', () => {
    const input = { ...defaultInput(DEFAULT_MASTER, '2026-12-16', 'manual'), manual: structuredClone(hinagata) };
    Object.assign(input.basic, { customerName: '客先', projectName: '工事', projectSite: '場所' });
    expect(validateInput(input, DEFAULT_MASTER)).toEqual({});
    input.manual.lines[3].qty = null;
    input.manual.discount = 1; // 値引きはマイナスで入力する
    expect(Object.keys(validateInput(input, DEFAULT_MASTER)).sort()).toEqual(['manual.discount', 'manual.lines.3.qty']);
    // 金額が1つも無い内訳は保存できない
    expect(validateInput({ ...input, manual: defaultManual() }, DEFAULT_MASTER)['manual.lines']).toBeTruthy();
  });
});
