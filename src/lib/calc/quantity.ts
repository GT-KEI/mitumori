import Decimal from 'decimal.js';
import { D, PI, ceil, num, sum, type Dec } from './decimal';
import type { EstimateParams, QuantityResult, QuantityRowInput } from './types';

export function isActiveRow(r: QuantityRowInput): boolean {
  return r.diameterMm !== null && r.diameterMm !== undefined && r.diameterMm > 0;
}

export interface QuantityRowDec {
  active: boolean;
  diameterMm: number;
  piles: Dec;
  drill1: Dec;
  improve1: Dec;
  additive: Dec;
  drillTotal: Dec;
  improveTotal: Dec;
  empty1: Dec;
  emptyTotal: Dec;
  soilVolume: Dec;
  cementPerPile: Dec;
  cementTotal: Dec;
}

/** 6-1 数量算定（明細1行ごと） */
export function calcQuantityRow(r: QuantityRowInput): QuantityRowDec {
  const active = isActiveRow(r);
  const piles = D(r.piles);
  const drill1 = D(r.drillLenM);
  const improve1 = D(r.improveLenM);
  const additive = D(r.additiveKgM3);
  const area = D(r.diameterMm ?? 0).div(2).div(1000).pow(2).mul(PI); // (φ/2/1000)² × 3.14
  const improveTotal = piles.mul(improve1);
  const soilVolume = area.mul(improveTotal);
  const empty1 = drill1.minus(improve1);
  return {
    active,
    diameterMm: r.diameterMm ?? 0,
    piles,
    drill1,
    improve1,
    additive,
    drillTotal: piles.mul(drill1),
    improveTotal,
    empty1,
    emptyTotal: piles.mul(empty1),
    soilVolume,
    cementPerPile: area.mul(improve1).mul(additive),
    cementTotal: soilVolume.mul(additive),
  };
}

export interface QuantityDec {
  rows: QuantityRowDec[];
  soilVolumeTotal: Dec;
  cementKgTotal: Dec;
  residualSoil: Dec;
  cementTon: Dec;
  waterTotal: Dec;
  waterPerDay: Dec | null;
  workDays: Dec;
}

/** 6-2 数量算定（集計） */
export function calcQuantityDec(rows: QuantityRowInput[], p: EstimateParams): QuantityDec {
  const rr = rows.map(calcQuantityRow);
  const act = rr.filter((r) => r.active);
  const soilVolumeTotal = sum(act.map((r) => r.soilVolume));
  const cementKgTotal = sum(act.map((r) => r.cementTotal));
  // 予想残土総量は小数2桁、使用水量は小数1桁で切上げ（元Excelは整数切上げ。どちらも金額計算には使わない）
  const residualSoil = soilVolumeTotal.mul(D(p.soilRatio)).toDecimalPlaces(2, Decimal.ROUND_CEIL);
  const cementTon = ceil(cementKgTotal.mul(D(1).plus(D(p.lossRatio))).div(1000));
  // 使用水量に改良日数を加算するのは Excel の式どおり（要領書の決定事項）
  const waterTotal = cementTon.mul(D(p.wcRatio)).plus(D(p.improveDays)).toDecimalPlaces(1, Decimal.ROUND_CEIL);
  const waterPerDay = D(p.improveDays).gt(0) ? waterTotal.div(D(p.improveDays)) : null;
  const workDays = D(p.improveDays).plus(D(p.setupDays)).plus(D(p.testPileDays)).plus(D(p.removalDays));
  return { rows: rr, soilVolumeTotal, cementKgTotal, residualSoil, cementTon, waterTotal, waterPerDay, workDays };
}

export function quantityToResult(q: QuantityDec): QuantityResult {
  const byDia = new Map<number, { piles: Dec; drillTotal: Dec; improveTotal: Dec }>();
  for (const r of q.rows) {
    if (!r.active) continue;
    const cur = byDia.get(r.diameterMm) ?? { piles: D(0), drillTotal: D(0), improveTotal: D(0) };
    byDia.set(r.diameterMm, {
      piles: cur.piles.plus(r.piles),
      drillTotal: cur.drillTotal.plus(r.drillTotal),
      improveTotal: cur.improveTotal.plus(r.improveTotal),
    });
  }
  return {
    rows: q.rows.map((r, i) => ({
      rowNo: i + 1,
      active: r.active,
      drillTotal: num(r.drillTotal),
      improveTotal: num(r.improveTotal),
      emptyLen1: num(r.empty1),
      emptyTotal: num(r.emptyTotal),
      soilVolume: num(r.soilVolume),
      cementPerPileKg: num(r.cementPerPile),
      cementTotalKg: num(r.cementTotal),
    })),
    soilVolumeTotal: num(q.soilVolumeTotal),
    cementKgTotal: num(q.cementKgTotal),
    residualSoil: num(q.residualSoil),
    cementTon: num(q.cementTon),
    waterTotal: num(q.waterTotal),
    waterPerDay: q.waterPerDay ? num(q.waterPerDay) : null,
    workDays: num(q.workDays),
    byDiameter: [...byDia.entries()]
      .sort((a, b) => b[0] - a[0])
      .map(([diameterMm, v]) => ({
        diameterMm,
        piles: num(v.piles),
        drillTotal: num(v.drillTotal),
        improveTotal: num(v.improveTotal),
      })),
  };
}
