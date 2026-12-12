import type { CalcResult, EstimateInput, MasterSnapshot } from '@/lib/calc/types';
import type { FieldErrors } from '@/lib/estimate/validate';
import type { ViewerResult } from '@/lib/estimate/view';

export interface TabProps {
  input: EstimateInput;
  /** 入力値の変更（下書きを直接書き換えてよい） */
  set: (fn: (draft: EstimateInput) => void) => void;
  result: CalcResult | ViewerResult;
  master: MasterSnapshot | null;
  readOnly: boolean;
  errors: FieldErrors;
}
