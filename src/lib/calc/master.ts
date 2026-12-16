import type { ManualLineInput, MasterSnapshot, MethodPair } from './types';

/** 提出見積の残額のうち技術管理費に回す割合（試験・諸単価マスタで管理） */
export const SUBMIT_TECH_RATIO_CODE = 'SUBMIT_TECH_RATIO';

/** 手入力用の見積条件文・内訳明細書のキー（METHOD_1 と METHOD_2 の組） */
export const manualSetKey = (method1Name: string, methodName: string) => `${method1Name}\n${methodName}`;

/** 工法の組で引く。METHOD_1 を持たない見積と、METHOD_2 だけをキーにしていた古い手入力用のスナップショットは METHOD_2 で引く */
const setOf = <T>(sets: Record<string, T> | undefined, p: MethodPair): T | undefined =>
  (p.method1Name ? sets?.[manualSetKey(p.method1Name, p.methodName ?? '')] : undefined) ?? sets?.[p.methodName ?? ''];

/** 工法の見積条件文の初期文 */
export function conditionsOf(m: MasterSnapshot, p: MethodPair): string[] {
  return setOf(m.conditionSets, p) ?? m.conditionTemplates;
}

/** 工法の内訳明細書の初期表示（手入力用）。マスタに未登録なら空 */
export function manualLinesOf(m: MasterSnapshot, p: MethodPair): ManualLineInput[] {
  return setOf(m.manualLineSets, p) ?? [];
}

export const TEST_NAMES: Record<string, string> = {
  HEAD_CORE: '頭部コア',
  HEAD_MOLD: '頭部モールドコア',
  DEEP_MOLD: '深部モールドコア',
  FULL_CORE: '全長コア',
};

export function priceOf(m: MasterSnapshot, code: string): number | undefined {
  return m.testPrices.find((t) => t.code === code)?.price;
}

/**
 * 固化材の種類 → 試験・諸単価マスタのコード。
 * 六価クロム対応型は従来の CEMENT。種類別のコードがマスタに無い場合も CEMENT を使う（過去の見積・マスタとの互換）。
 */
export const CEMENT_PRICE_CODES: Record<string, string> = {
  六価クロム対応型固化材: 'CEMENT',
  有機質土用固化材: 'CEMENT_ORG',
};

/** 固化材単価（原価）のコード。マスタに無ければ CEMENT */
export function cementPriceCode(m: MasterSnapshot, cementType: string): string {
  const code = CEMENT_PRICE_CODES[cementType] ?? 'CEMENT';
  return priceOf(m, code) !== undefined ? code : 'CEMENT';
}

/** 固化材 提出単価＝原価の固化材単価＋4,000円/t（元Excelの基準案件 19,000→23,000 と同じ） */
export const CEMENT_SUBMIT_MARKUP = 4000;
export function defaultCementSubmitPrice(m: MasterSnapshot, cementType: string): number {
  return (priceOf(m, cementPriceCode(m, cementType)) ?? 0) + CEMENT_SUBMIT_MARKUP;
}

export function testName(m: MasterSnapshot, code: string): string {
  return m.testPrices.find((t) => t.code === code)?.name ?? TEST_NAMES[code] ?? code;
}

export function unitPriceOf(m: MasterSnapshot, diameterMm: number) {
  return m.unitPrices.find((u) => u.diameterMm === diameterMm);
}

export function companyOf(m: MasterSnapshot, code: string) {
  return m.companies.find((c) => c.code === code);
}
