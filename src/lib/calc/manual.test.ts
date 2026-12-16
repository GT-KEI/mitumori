import { describe, expect, it } from 'vitest';
import { calculate } from './index';
import { calcManual, defaultManual, emptyManualLine, isBlankManual, manualPages, printedLines, sameManualLines } from './manual';
import { DEFAULT_MASTER, OPTIONS, defaultInput, formatOfMethod0 } from './defaults';
import { manualLinesOf, manualSetKey } from './master';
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

describe('手入力用の数量算定', () => {
  it('GT⇔ES見積形式と同じ計算で、御見積金額は変わらない', () => {
    const row = { location: 'a', diameterMm: 600, piles: 10, drillLenM: 5, improveLenM: 4, additiveKgM3: 300, note: '' };
    const manual = { ...defaultInput(DEFAULT_MASTER, '2026-12-16', 'manual'), manual: hinagata, rows: [row] };
    const standard = { ...defaultInput(DEFAULT_MASTER, '2026-12-16'), rows: [row] };
    const r = calculate(manual, DEFAULT_MASTER);
    expect(r.quantity).toEqual(calculate(standard, DEFAULT_MASTER).quantity);
    expect(r.quantity.cementTon).toBeGreaterThan(0);
    expect(r.submit.total).toBe(29000000);
  });

  it('空欄でも保存でき、φ を選んだ行は入力チェックする', () => {
    const input = { ...defaultInput(DEFAULT_MASTER, '2026-12-16', 'manual'), manual: structuredClone(hinagata) };
    Object.assign(input.basic, { customerName: '客先', projectName: '工事', projectSite: '場所' });
    expect(validateInput(input, DEFAULT_MASTER)).toEqual({});
    input.rows[0].diameterMm = 600;
    expect(validateInput(input, DEFAULT_MASTER)['rows.0.piles']).toBeTruthy();
  });
});

describe('マスタ「内訳明細書」', () => {
  const [m1, , m3] = OPTIONS.methodName;
  const template = [emptyManualLine('heading', '【施工費】'), item('改良工', null, 'm', 5000), emptyManualLine('subtotal', '小計')];
  const master = { ...DEFAULT_MASTER, manualLineSets: { [m1]: template, [m3]: [] } };

  it('既定の工法の行を新規見積に写し、元のマスタは変わらない', () => {
    const input = defaultInput(master, '2026-12-16', 'manual');
    expect(input.manual!.lines).toEqual(template);
    input.manual!.lines[1].qty = 10;
    expect(template[1].qty).toBeNull();
    expect(calcManual(input.manual!).total).toBe(50000);
  });

  it('未登録の工法は空欄の明細15行', () => {
    const manualMethods = [{ name: '鋼管杭工法', methods: [m3] }];
    const lines = defaultInput({ ...master, manualMethods }, '2026-12-16', 'manual').manual!.lines;
    expect(lines).toHaveLength(15);
    expect(isBlankManual(lines)).toBe(true);
    expect(isBlankManual(template)).toBe(false);
  });

  it('手入力の工法は METHOD_1 と METHOD_2 の組で引く。既定は工法表記マスタの先頭', () => {
    const manualMethods = [{ name: '鋼管杭工法', methods: ['礎オメガ工法'] }, { name: '別の分類', methods: ['礎オメガ工法'] }];
    const key = manualSetKey('鋼管杭工法', '礎オメガ工法');
    const m = { ...DEFAULT_MASTER, manualMethods, conditionSets: { [key]: ['条件'] }, manualLineSets: { [key]: template } };
    const input = defaultInput(m, '2026-12-16', 'manual');
    expect(input.basic).toMatchObject({ method1Name: '鋼管杭工法', methodName: '礎オメガ工法' });
    expect(input.conditions).toEqual(['条件']);
    expect(input.manual!.lines).toEqual(template);
    expect(manualLinesOf(m, { method1Name: '別の分類', methodName: '礎オメガ工法' })).toEqual([]);
    // GT⇔ES見積形式は METHOD_1 を持たず、METHOD_2 は一覧の先頭
    expect(defaultInput({ ...m, standardMethods: ['新しい工法'] }, '2026-12-16').basic.methodName).toBe('新しい工法');
    expect(defaultInput(m, '2026-12-16').basic.method1Name).toBeUndefined();
  });

  it('項目の順が違っても中身が同じなら同じとみなす', () => {
    const reordered = template.map((l) => Object.fromEntries(Object.entries(l).reverse()) as unknown as ManualLineInput);
    expect(sameManualLines(template, reordered)).toBe(true);
    expect(sameManualLines(template, [...template, emptyManualLine()])).toBe(false);
  });
});

describe('帳票のページ分け', () => {
  const pages = (n: number) => manualPages({ lines: Array.from({ length: n }, (_, i) => item(String(i), 1, '式', 1)), discount: 0 });
  it('どのページも必ず15行。最大45行で3ページ', () => {
    expect([0, 1, 15, 16, 30, 31, 45].map((n) => pages(n).length)).toEqual([1, 1, 1, 2, 2, 3, 3]);
    expect(pages(31).every((p) => p.length === 15)).toBe(true);
    expect(pages(31)[2][0].name).toBe('30');
    expect(manualPages(undefined)).toHaveLength(1);
  });
  it('46行は入力エラー', () => {
    const e = (n: number) => validateInput({ ...defaultInput(DEFAULT_MASTER, '2026-12-16', 'manual'), manual: { lines: pages(45).flat().concat(pages(1)[0]).slice(0, n), discount: 0 } }, DEFAULT_MASTER)['manual.lines'];
    expect(e(45)).toBeUndefined();
    expect(e(46)).toContain('45行');
  });
});

describe('新規作成の既定の形式', () => {
  it('METHOD_0 で判定する', () => {
    const [std, man] = OPTIONS.method0;
    expect(std).toBe('GT⇔ES見積形式');
    expect(formatOfMethod0(man)).toBe('manual');
    expect(formatOfMethod0(std)).toBe('standard');
    expect(formatOfMethod0(undefined)).toBe('standard');
  });
});
