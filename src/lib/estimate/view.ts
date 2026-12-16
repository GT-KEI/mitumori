// API が返す見積データの形と、閲覧者（viewer）向けの社内情報の除去
import type { CalcResult, EstimateInput, MasterSnapshot } from '../calc/types';

export interface EstimateDto {
  id: number;
  estimateNo: string;
  version: number;
  updatedAt: string;
  updatedByName: string;
  internal: boolean; // false のときは社内情報を除いた閲覧者用
  input: EstimateInput;
  master: MasterSnapshot | null;
  result: CalcResult | ViewerResult;
  draft: { input: EstimateInput; savedAt: string } | null;
}

export interface ViewerResult {
  manual?: CalcResult['manual']; // 手入力用（客先に出す金額だけなので渡す）
  quantity: CalcResult['quantity'];
  submit: Pick<CalcResult['submit'], 'listPrice' | 'lines' | 'detailTotal' | 'techFee' | 'overhead' | 'total'>;
}

export const isFullResult = (r: CalcResult | ViewerResult): r is CalcResult => 'cost' in r;

/** viewer には掛率・NET・利益・原価単価を渡さない（API側で除去） */
export function redactInput(input: EstimateInput): EstimateInput {
  return {
    ...input,
    params: { ...input.params, gtNet: 0, gtRate: 0, endoRate: 0, agreedRate: 0, overheadRate: 0 },
    costSheet: [], // 原価計算は社内用
  };
}

export function redactResult(r: CalcResult): ViewerResult {
  const { listPrice, lines, detailTotal, techFee, overhead, total } = r.submit;
  return { manual: r.manual, quantity: r.quantity, submit: { listPrice, lines, detailTotal, techFee, overhead, total } };
}
