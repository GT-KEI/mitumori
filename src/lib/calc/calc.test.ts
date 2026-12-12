import { describe, expect, it } from 'vitest';
import { calculate } from './index';
import { DEFAULT_MASTER, DEFAULT_PARAMS, defaultInput } from './defaults';
import { defaultCementSubmitPrice } from './master';
import type { EstimateLine, EstimateParams, QuantityRowInput } from './types';

const row = (o: Partial<QuantityRowInput>): QuantityRowInput => ({
  location: '',
  diameterMm: 600,
  piles: 76,
  drillLenM: 1.7,
  improveLenM: 1.4,
  additiveKgM3: 300,
  note: '',
  ...o,
});

const params = (o: Partial<EstimateParams> = {}): EstimateParams => ({
  ...DEFAULT_PARAMS,
  improveDays: 2, // 元Excelの基準案件（初期値は0）
  test1Code: 'HEAD_MOLD',
  test2Code: 'DEEP_MOLD',
  gtNet: 850000,
  ...o,
});

const line = (lines: EstimateLine[], key: string) => {
  const l = lines.find((x) => x.key === key);
  if (!l) throw new Error(`line ${key} not found`);
  return l;
};

describe('TC-01 基準案件（元Excel）', () => {
  const r = calculate({ rows: [row({})], params: params() }, DEFAULT_MASTER);

  it('数量算定', () => {
    expect(r.quantity.soilVolumeTotal).toBe(30.06864);
    expect(r.quantity.cementKgTotal).toBe(9020.592);
    expect(r.quantity.cementTon).toBe(10);
    expect(r.quantity.residualSoil).toBe(6.02); // 30.06864×0.2=6.013728 を小数2桁で切上げ（元Excelは整数で7）
    expect(r.quantity.waterTotal).toBe(8);
    expect(r.quantity.waterPerDay).toBe(4);
    expect(r.quantity.workDays).toBe(2);
    expect(r.cost.workDays).toBe(2);
  });

  it('原価見積', () => {
    const L = r.cost.lines;
    expect(line(L, 'WORK_1').unitPrice).toBe(3100);
    expect(line(L, 'WORK_1').amount).toBe(235600);
    expect(line(L, 'WORK_1').name).toBe('施工費（2日間）');
    expect(line(L, 'WORK_1').spec).toBe('Φ600㎜ 1.7m(1.4m)');
    expect(line(L, 'HEAD').amount).toBe(76000);
    expect(line(L, 'HEAD').spec).toBe('76本');
    expect(line(L, 'CEMENT').amount).toBe(190000);
    expect(line(L, 'CEMENT').name).toBe('固化材費 300㎏/㎥');
    expect(line(L, 'CEMENT').spec).toBe('六価クロム対応型固化材(10％ロス含む)');
    expect(line(L, 'SILO').amount).toBe(0);
    expect(line(L, 'TRANSPORT').amount).toBe(80000);
    expect(line(L, 'ASSEMBLY').amount).toBe(30000);
    expect(line(L, 'MACHINE').amount).toBe(40000);
    expect(line(L, 'BH').amount).toBe(44000);
    expect(line(L, 'SAMPLE').amount).toBe(20000);
    expect(line(L, 'MIX').amount).toBe(40000);
    expect(line(L, 'CR6').amount).toBe(15000);
    expect(line(L, 'TEST1').amount).toBe(30000);
    expect(line(L, 'TEST2').amount).toBe(20000);
    expect(line(L, 'UCS').amount).toBe(40000);
    expect(line(L, 'RESIST').amount).toBe(0);
    expect(line(L, 'TECH').amount).toBe(140000);
    expect(r.cost.overhead).toBe(50030);
    expect(r.cost.adjustment).toBe(-200630);
    expect(r.cost.total).toBe(850000);
    const sumLines = L.reduce((a, l) => a + l.amount, 0);
    expect(sumLines).toBe(850000);
  });

  it('提出見積', () => {
    expect(r.submit.coefficient).toBe(1.53);
    expect(r.submit.listPrice).toBe(1300500);
    // 固化材 提出単価＝原価 19,000＋3,000＝22,000（元Excelは手入力の 23,000 で 230,000／技術管理費 20,000）
    expect(line(r.submit.lines, 'CEMENT').unitPrice).toBe(22000);
    expect(line(r.submit.lines, 'CEMENT').amount).toBe(220000);
    expect(r.submit.detailTotal).toBe(1246018);
    expect(r.submit.techFee).toBe(30000);
    expect(r.submit.overhead).toBe(24482); // Excel では 24,481.999… になる箇所
    expect(r.submit.total).toBe(1300500);
    expect(r.submit.lines.some((l) => l.key === 'ADJUST')).toBe(false);
    expect(r.submit.cementRatio).toBe(1.16); // 22,000 ÷ 19,000
    expect(r.submit.cementDiff).toBe(70700); // 10t ×（19,000×1.53 − 22,000）
  });

  it('利益管理', () => {
    expect(r.profit.endoNet).toBe(1100000);
    expect(r.profit.profit).toBe(250000);
    expect(Math.round(r.profit.profitRate * 1000) / 10).toBe(22.7);
    expect(r.profit.agreedAmount).toBe(990000);
    expect(r.profit.finalProfit).toBe(140000);
    expect(Math.round(r.profit.finalProfitRate * 1000) / 10).toBe(14.1);
  });

  it('端数調整がマイナスなので警告なし', () => {
    expect(r.warnings).toEqual([]);
  });
});

describe('TC-02 明細5行（φがすべて異なる）＋ 6行目以降も施工費に出る', () => {
  const dias = [1400, 1200, 1000, 800, 600, 500];
  const rows = dias.map((d, i) => row({ diameterMm: d, piles: i + 1, drillLenM: 5, improveLenM: 4 }));
  const r = calculate({ rows, params: params() }, DEFAULT_MASTER);

  it('全行の施工費単価が floor(改良単価×改良長 + 空堀単価×空堀長)', () => {
    dias.forEach((d, i) => {
      const up = DEFAULT_MASTER.unitPrices.find((u) => u.diameterMm === d)!;
      const l = line(r.cost.lines, `WORK_${i + 1}`);
      expect(l.unitPrice).toBe(Math.floor(up.improvePrice * 4 + up.emptyPrice * 1));
      expect(l.qty).toBe(i + 1);
    });
    expect(line(r.cost.lines, 'WORK_2').name).toBe('');
    expect(line(r.cost.lines, 'WORK_1').remark).toBe('GI50'); // 施工機名は1行目のみ
    expect(line(r.cost.lines, 'WORK_2').remark).toBe('');
  });

  it('天端処理費 = Σ(本数 × 杭頭処理単価)', () => {
    const expected = dias.reduce((a, d, i) => a + (i + 1) * DEFAULT_MASTER.unitPrices.find((u) => u.diameterMm === d)!.headPrice, 0);
    expect(line(r.cost.lines, 'HEAD').amount).toBe(expected);
    expect(line(r.cost.lines, 'HEAD').spec).toBe('21本');
  });

  it('φが空の行は施工費に出ない', () => {
    const r2 = calculate({ rows: [row({}), row({ diameterMm: null })], params: params() }, DEFAULT_MASTER);
    expect(r2.cost.lines.filter((l) => l.key.startsWith('WORK_')).length).toBe(1);
  });
});

describe('TC-03 空堀なし', () => {
  const r = calculate({ rows: [row({ drillLenM: 1.4, improveLenM: 1.4 })], params: params() }, DEFAULT_MASTER);
  it('空堀 0、仕様表示', () => {
    expect(r.quantity.rows[0].emptyTotal).toBe(0);
    expect(line(r.cost.lines, 'WORK_1').unitPrice).toBe(2800);
    expect(line(r.cost.lines, 'WORK_1').spec).toBe('Φ600㎜ 1.4m(1.4m)');
  });
});

describe('TC-04 GI130・BH 0.7・全長コア', () => {
  const r = calculate(
    { rows: [row({})], params: params({ machineCode: 'GI130', bhCode: '0.7', test2Code: 'FULL_CORE' }) },
    DEFAULT_MASTER,
  );
  it('マスタ参照が切り替わる', () => {
    expect(line(r.cost.lines, 'TRANSPORT').amount).toBe(300000);
    expect(line(r.cost.lines, 'ASSEMBLY').amount).toBe(100000);
    expect(line(r.cost.lines, 'MACHINE').amount).toBe(160000);
    expect(line(r.cost.lines, 'BH').amount).toBe(2 * 25000 + 100000);
    expect(line(r.cost.lines, 'TEST2').amount).toBe(160000);
    expect(line(r.cost.lines, 'TEST2').spec).toBe('全長コア');
    expect(line(r.cost.lines, 'WORK_1').remark).toBe('GI130');
  });
});

describe('TC-05 固化材量がちょうど整数tになる', () => {
  // (1000/2/1000)²×3.14 × 4本×50m = 157 m³、×1000kg = 157,000kg、ロス0 → 157t ちょうど
  const r = calculate(
    { rows: [row({ diameterMm: 1000, piles: 4, drillLenM: 50, improveLenM: 50, additiveKgM3: 1000 })], params: params({ lossRatio: 0 }) },
    DEFAULT_MASTER,
  );
  it('切り上げで 1t 増えない', () => {
    expect(r.quantity.cementKgTotal).toBe(157000);
    expect(r.quantity.cementTon).toBe(157);
  });
  it('使用水量・残土も整数ちょうどなら増えない', () => {
    const r2 = calculate({ rows: [row({})], params: params({ wcRatio: 0.5 }) }, DEFAULT_MASTER);
    expect(r2.quantity.waterTotal).toBe(7); // 10×0.5+2 = 7 ちょうど
  });
});

describe('TC-06 GT掛率 0.7・遠藤ソイル掛率 0.85', () => {
  const r = calculate({ rows: [row({})], params: params({ gtRate: 0.7, endoRate: 0.85 }) }, DEFAULT_MASTER);
  it('係数 1.42、提出合計＝上代、NETが10万円単位', () => {
    expect(r.submit.coefficient).toBe(1.42);
    expect(r.submit.listPrice).toBe(1207000);
    expect(r.submit.total).toBe(r.submit.listPrice);
    expect(r.profit.endoNet % 100000).toBe(0);
    expect(r.profit.endoNet).toBe(1100000); // ceil(1,207,000×0.85/100,000)=ceil(10.2595)=11
  });
});

describe('その他', () => {
  it('端数調整がプラスなら警告', () => {
    const r = calculate({ rows: [row({})], params: params({ gtNet: 2000000 }) }, DEFAULT_MASTER);
    expect(r.cost.adjustment).toBeGreaterThan(0);
    expect(r.warnings.length).toBeGreaterThan(0);
  });
  it('日数が小数：施工日数 M29 は合計のまま、原価の日数 N23 = INT(M29+0.9)', () => {
    const r = calculate({ rows: [row({})], params: params({ improveDays: 1.5, setupDays: 0.5, testPileDays: 0.5 }) }, DEFAULT_MASTER);
    expect(r.quantity.workDays).toBe(2.5);
    expect(r.cost.workDays).toBe(3); // INT(3.4)
    expect(line(r.cost.lines, 'TECH').amount).toBe(210000);
    expect(r.quantity.waterTotal).toBe(7.5); // 10×0.6+1.5=7.5（小数1桁で切上げ。元Excelは整数で8）
    expect(r.quantity.waterPerDay).toBe(5);
  });
  it('改良日数0でも落ちない', () => {
    const r = calculate({ rows: [row({})], params: params({ improveDays: 0 }) }, DEFAULT_MASTER);
    expect(r.quantity.waterPerDay).toBeNull();
  });
});

describe('固化材の種類ごとの単価（原価）', () => {
  const withPrice = (code: string, price: number) => ({
    ...DEFAULT_MASTER,
    testPrices: DEFAULT_MASTER.testPrices.map((t) => (t.code === code ? { ...t, price } : t)),
  });
  it('有機質土用は CEMENT_ORG の単価（10t × 25,000）', () => {
    const m = withPrice('CEMENT_ORG', 25000);
    const r = calculate({ rows: [row({})], params: params({ cementType: '有機質土用固化材' }) }, m);
    expect(line(r.cost.lines, 'CEMENT').unitPrice).toBe(25000);
    expect(line(r.cost.lines, 'CEMENT').amount).toBe(250000);
    // 提出単価も種類別の原価＋3,000（28,000 ÷ 25,000）
    expect(line(r.submit.lines, 'CEMENT').unitPrice).toBe(28000);
    expect(r.submit.cementRatio).toBe(1.12);
  });
  it('六価クロム対応型は従来どおり CEMENT の単価', () => {
    const m = withPrice('CEMENT_ORG', 25000);
    const r = calculate({ rows: [row({})], params: params({ cementType: '六価クロム対応型固化材' }) }, m);
    expect(line(r.cost.lines, 'CEMENT').unitPrice).toBe(19000);
  });
  it('マスタに CEMENT_ORG が無い（過去の見積のスナップショット）なら CEMENT を使い、警告も出さない', () => {
    const m = { ...DEFAULT_MASTER, testPrices: DEFAULT_MASTER.testPrices.filter((t) => t.code !== 'CEMENT_ORG') };
    const r = calculate({ rows: [row({})], params: params({ cementType: '有機質土用固化材' }) }, m);
    expect(line(r.cost.lines, 'CEMENT').unitPrice).toBe(19000);
    expect(r.warnings.some((w) => w.includes('CEMENT'))).toBe(false);
  });
});

describe('固化材 提出単価の初期値', () => {
  it('新規見積は原価の固化材単価＋3,000円', () => {
    expect(defaultInput(DEFAULT_MASTER, '2026-12-12').params.cementSubmitPrice).toBe(19000 + 3000);
  });
  it('固化材種類ごとの原価に合わせる', () => {
    const m = { ...DEFAULT_MASTER, testPrices: DEFAULT_MASTER.testPrices.map((t) => (t.code === 'CEMENT_ORG' ? { ...t, price: 25000 } : t)) };
    expect(defaultCementSubmitPrice(m, '有機質土用固化材')).toBe(28000);
    expect(defaultCementSubmitPrice(m, '六価クロム対応型固化材')).toBe(22000);
  });
});
