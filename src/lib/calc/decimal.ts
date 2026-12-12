import Decimal from 'decimal.js';

// 金額・数量は浮動小数点を使わず Decimal で計算する（要領書 6章 共通ルール）
const Dec = Decimal.clone({ precision: 40, rounding: Decimal.ROUND_HALF_UP });
export type Dec = Decimal;

/** number は一度文字列にしてから Decimal 化する（1.7 → "1.7"） */
export function D(v: number | string | Decimal | null | undefined): Decimal {
  if (v === null || v === undefined || v === '') return new Dec(0);
  if (typeof v === 'number') return Number.isFinite(v) ? new Dec(String(v)) : new Dec(0);
  return new Dec(v);
}

/** Excel と同じ円周率（Math.PI は使わない） */
export const PI = D('3.14');

/** Excel の INT(x)：x 以下の最大の整数 */
export const floor = (x: Decimal) => x.floor();
/** Excel の INT(x+0.9999…) 相当の切り上げ */
export const ceil = (x: Decimal) => x.ceil();

export const sum = (xs: Decimal[]) => xs.reduce((a, b) => a.plus(b), D(0));

export const num = (x: Decimal) => x.toNumber();

/** 長さ表示用：小数2桁まで、末尾の0は付けない（1.70 → "1.7"） */
export function lenText(x: Decimal): string {
  return x.toDecimalPlaces(2).toString();
}
