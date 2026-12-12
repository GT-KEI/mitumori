import { describe, expect, it } from 'vitest';
import { calcCostSheet, emptyCostColumn } from './costSheet';

// 「報国⇔GT 原価.xlsx」の C列（万円）を円にした値
const excelCol = {
  ...emptyCostColumn(),
  agreedDate: '2026-12-01',
  hokokuNet: 800000,
  hokokuDailyRate: 230000,
  hokokuDays: 1,
  cementTon: 20,
  cementPrice: 21000,
  gtDailyRate: 230000,
  gtDays: 2,
};

describe('原価計算（報国⇔GT）', () => {
  it('Excel の C列と同じ計算になる', () => {
    const r = calcCostSheet([excelCol]);
    const c = r.columns[0];
    expect(c.gtReturn).toBe(230000); // C8
    expect(c.hokokuDone).toBe(570000); // C9
    expect(c.cementAmount).toBe(420000); // C11
    expect(c.hokokuProfit).toBe(150000); // C12
    expect(c.perDay).toBe(75000); // C13 = C12 / C19
    expect(c.hokokuRun).toBe(570000); // C16
    expect(c.gtAmount).toBe(736000); // C20 = INT(230000*2*1.6)
    expect(c.gtRun).toBe(736000); // C24
    expect(c.total).toBe(1306000); // C28
  });

  it('GT分は円未満を切り捨て、調整・ES分を足す', () => {
    const r = calcCostSheet([{ ...excelCol, gtDailyRate: 100001, gtDays: 1.5, gtAdjust: -1000, hokokuAdjust: 5000, esAmount: 30000 }]);
    const c = r.columns[0];
    expect(c.gtAmount).toBe(240002); // INT(100001*1.5*1.6 = 240002.4)
    expect(c.gtRun).toBe(239002);
    expect(c.hokokuRun).toBe(575000);
    expect(c.total).toBe(575000 + 239002 + 30000);
  });

  it('合計列は各列の和。一日当りは合計の報国利益 ÷ 合計の GT 施工日数', () => {
    const r = calcCostSheet([excelCol, { ...emptyCostColumn(), hokokuNet: 100000, gtDays: 0 }]);
    expect(r.columns[1].perDay).toBeNull(); // 0日は「—」
    expect(r.total.hokokuNet).toBe(900000);
    expect(r.total.hokokuProfit).toBe(250000);
    expect(r.total.gtDays).toBe(2);
    expect(r.total.perDay).toBe(125000);
    expect(r.total.total).toBe(1306000 + 100000);
  });

  it('列が無ければ合計は0', () => {
    const r = calcCostSheet([]);
    expect(r.columns).toEqual([]);
    expect(r.total.total).toBe(0);
    expect(r.total.perDay).toBeNull();
  });
});
