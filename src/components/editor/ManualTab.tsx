'use client';
import type { ManualInput } from '@/lib/calc/types';
import { yen } from '@/lib/format';
import { ErrorText, IntInput } from '../fields';
import { ManualLinesTable } from '../ManualLinesTable';
import type { TabProps } from './types';

/** 手入力用 ② 見積内訳（一般見積書ひな形の「見積明細書」と「見積書」の値引き・合計） */
export function ManualTab({ input, set, result, readOnly, errors }: TabProps) {
  const m = input.manual ?? { lines: [], discount: 0 };
  const res = result.manual;
  const edit = (fn: (x: ManualInput) => void) =>
    set((d) => {
      d.manual ??= { lines: [], discount: 0 };
      fn(d.manual);
    });
  return (
    <div className="card">
      <div className="toolbar" style={{ marginBottom: 8 }}>
        <h2 style={{ margin: 0 }}>内訳明細書</h2>
        <span className="muted" style={{ fontSize: 12 }}>
          金額＝数量×単価（円未満切り捨て）。単価が空なら金額を直接入力できます。小計＝前の小計より後の明細の合計、累計＝先頭からの明細の合計
        </span>
      </div>
      {errors['manual.lines'] && <div className="notice error">{errors['manual.lines']}</div>}
      <ManualLinesTable lines={m.lines} result={res} readOnly={readOnly} error={(k) => errors[`manual.lines.${k}`]} edit={(fn) => edit((x) => fn(x.lines))} />
      <h2>御見積金額（表紙）</h2>
      <div className="form fit">
        <label>内訳合計</label>
        <div className="r">{yen(res?.detailTotal)} 円</div>
        <label>値引き（マイナスで入力）</label>
        <div>
          <IntInput value={m.discount} readOnly={readOnly} error={errors['manual.discount']} suffix="円" onChange={(v) => edit((x) => void (x.discount = v))} />
          <ErrorText error={errors['manual.discount']} />
        </div>
        <label>御見積金額（税抜）</label>
        <div className="strong">{yen(res?.total)} 円</div>
      </div>
    </div>
  );
}
