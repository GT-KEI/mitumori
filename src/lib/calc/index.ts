import { D, ceil, floor, num, sum, type Dec } from './decimal';
import { amountOf, calcCostDec, techRatioOf, toLine, type LineDec } from './cost';
import { CEMENT_SUBMIT_MARKUP, cementPriceCode, priceOf } from './master';
import { manualCalcResult } from './manual';
import { calcQuantityDec, quantityToResult } from './quantity';
import type { CalcResult, EstimateInput, MasterSnapshot } from './types';

export * from './types';

/**
 * 見積の全計算（数量算定 → 原価見積 → 提出見積 → 利益管理）。
 * 画面とサーバーで同じ関数を使い、保存時はサーバー側の結果を正とする。
 */
export function calculate(input: Pick<EstimateInput, 'rows' | 'params' | 'format' | 'manual'>, m: MasterSnapshot): CalcResult {
  if (input.format === 'manual') return manualCalcResult(input.manual, quantityToResult(calcQuantityDec(input.rows, input.params)));
  const { rows, params: p } = input;
  const warnings: string[] = [];

  const q = calcQuantityDec(rows, p);
  const cost = calcCostDec(rows, p, m, q, warnings);

  // ---- 6-4 提出見積（遠藤ソイル → 客先） ----
  const gtRate = D(p.gtRate);
  if (gtRate.lte(0)) warnings.push('グランドテック掛率が0以下です');
  const coefficient = gtRate.gt(0) ? floor(D(100).div(gtRate)).div(100) : D(0); // INT(100/掛率)/100
  const gtNet = D(p.gtNet);
  const listPrice = gtNet.mul(coefficient);

  // 固化材 提出単価＝③（原価）の固化材費の単価＋4,000円（入力値 p.cementSubmitPrice は使わない）
  const cementCost = D(priceOf(m, cementPriceCode(m, p.cementType)) ?? 0);
  const cementLine = cost.detailLines.find((l) => l.key === 'CEMENT');
  const cementSubmit = (cementLine?.unitPrice ?? cementCost).plus(CEMENT_SUBMIT_MARKUP);
  const submitDetail: LineDec[] = cost.detailLines.map((l) => ({
    ...l,
    unitPrice: l.key === 'CEMENT' ? cementSubmit : l.unitPrice.mul(coefficient),
  }));
  const detailTotal = sum(submitDetail.map(amountOf));
  const remainder = listPrice.minus(detailTotal);
  if (remainder.lt(0)) warnings.push('提出見積の明細合計が提出上代を超えています（残額がマイナス）');
  const techFee = floor(remainder.mul(techRatioOf(m)).div(10000)).mul(10000); // 1万円未満切り捨て
  const submitOverhead = remainder.minus(techFee); // 端数はすべて諸経費で吸収

  const cementRatio = cementCost.gt(0) ? cementSubmit.div(cementCost).toDecimalPlaces(2) : D(0);
  const cementDiff = D(cementLine?.qty ?? 0).mul(cementCost.mul(coefficient).minus(cementSubmit));

  // ---- 6-5 利益管理 ----
  const endoNet = ceil(listPrice.mul(D(p.endoRate)).div(100000)).mul(100000); // 10万円単位切り上げ
  const profit = endoNet.minus(gtNet);
  const agreedAmount = endoNet.mul(D(1).plus(D(p.agreedRate)));
  const finalProfit = agreedAmount.minus(gtNet);

  const one = (key: string, name: string, v: Dec): LineDec => ({
    key,
    name,
    spec: '',
    unit: '式',
    qty: D(1),
    unitPrice: v,
    remark: '',
  });

  return {
    quantity: quantityToResult(q),
    cost: {
      workDays: num(cost.workDays),
      lines: [
        ...cost.detailLines,
        cost.techLine,
        one('OVERHEAD', '諸経費', cost.overhead),
        one('ADJUST', '端数調整', cost.adjustment),
      ].map(toLine),
      subtotal: num(cost.subtotal),
      overhead: num(cost.overhead),
      adjustment: num(cost.adjustment),
      total: num(cost.total),
    },
    submit: {
      coefficient: num(coefficient),
      listPrice: num(listPrice),
      lines: [...submitDetail, one('TECH', '技術管理費', techFee), one('OVERHEAD', '諸経費', submitOverhead)].map(toLine),
      detailTotal: num(detailTotal),
      remainder: num(remainder),
      techFee: num(techFee),
      overhead: num(submitOverhead),
      total: num(detailTotal.plus(techFee).plus(submitOverhead)),
      cementRatio: num(cementRatio),
      cementDiff: num(cementDiff),
    },
    profit: {
      endoNet: num(endoNet),
      profit: num(profit),
      profitRate: endoNet.isZero() ? 0 : num(profit.div(endoNet)),
      agreedAmount: num(agreedAmount),
      finalProfit: num(finalProfit),
      finalProfitRate: agreedAmount.isZero() ? 0 : num(finalProfit.div(agreedAmount)),
    },
    warnings,
  };
}
