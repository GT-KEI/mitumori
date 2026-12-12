import type { MasterSnapshot } from './types';

/** 提出見積の残額のうち技術管理費に回す割合（試験・諸単価マスタで管理） */
export const SUBMIT_TECH_RATIO_CODE = 'SUBMIT_TECH_RATIO';

export const TEST_NAMES: Record<string, string> = {
  HEAD_CORE: '頭部コア',
  HEAD_MOLD: '頭部モールドコア',
  DEEP_MOLD: '深部モールドコア',
  FULL_CORE: '全長コア',
};

export function priceOf(m: MasterSnapshot, code: string): number | undefined {
  return m.testPrices.find((t) => t.code === code)?.price;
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
