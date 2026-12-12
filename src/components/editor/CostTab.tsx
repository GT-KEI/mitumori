'use client';
import { OPTIONS } from '@/lib/calc/defaults';
import { TEST_NAMES, defaultCementSubmitPrice } from '@/lib/calc/master';
import type { EstimateParams } from '@/lib/calc/types';
import { isFullResult } from '@/lib/estimate/view';
import { ErrorText, IntInput, NumInput, Select } from '../fields';
import { LinesTable } from './LinesTable';
import type { TabProps } from './types';

/** ③ 見積内訳（グランドテック）：見積シート 22〜53行 */
export function CostTab({ input, set, result, readOnly, errors, master }: TabProps) {
  const p = input.params;
  const setParam = <K extends keyof EstimateParams>(k: K, v: EstimateParams[K]) => set((d) => void (d.params[k] = v));
  const int = (k: keyof EstimateParams & string, suffix: string) => (
    <IntInput
      value={p[k] as number}
      suffix={suffix}
      readOnly={readOnly}
      error={errors[`params.${k}`]}
      onChange={(v) => setParam(k, v as never)}
    />
  );
  if (!isFullResult(result)) return null;

  return (
    <>
      <div className="card">
        <h2 style={{ marginTop: 0 }}>見積条件の選択・数量</h2>
        <div className="row-gap">
          <div className="form fit">
            <label>施工機</label>
            <Select value={p.machineCode} options={OPTIONS.machine} disabled={readOnly} onChange={(v) => setParam('machineCode', v)} />
            <label>バックホウ（BH）</label>
            <Select value={p.bhCode} options={OPTIONS.backhoe} disabled={readOnly} onChange={(v) => setParam('bhCode', v)} />
            <label>試験1（頭部）</label>
            <Select value={p.test1Code} options={OPTIONS.test1} labels={TEST_NAMES} disabled={readOnly} onChange={(v) => setParam('test1Code', v)} />
            <label>試験2（深部）</label>
            <Select value={p.test2Code} options={OPTIONS.test2} labels={TEST_NAMES} disabled={readOnly} onChange={(v) => setParam('test2Code', v)} />
            <label>固化材種類</label>
            <Select
              value={p.cementType as (typeof OPTIONS.cementType)[number]}
              options={OPTIONS.cementType}
              disabled={readOnly}
              onChange={(v) =>
                set((d) => {
                  d.params.cementType = v;
                  // 固化材 提出単価は「原価の固化材単価＋3,000円」に合わせ直す（④で手修正も可）
                  if (master) d.params.cementSubmitPrice = defaultCementSubmitPrice(master, v);
                })
              }
            />
            <label>サンプル採取の備考</label>
            <Select
              value={p.sampleNote as (typeof OPTIONS.sampleNote)[number]}
              options={OPTIONS.sampleNote}
              disabled={readOnly}
              onChange={(v) => setParam('sampleNote', v)}
            />
          </div>
          <div className="form fit">
            <label>サイロ台数</label>
            {int('siloCount', '台')}
            <label>搬入回数</label>
            {int('transportCount', '回')}
            <label>段取回数</label>
            {int('setupCount', '回')}
            <label>BH台数</label>
            {int('bhCount', '台')}
            <label>サンプル採取箇所</label>
            {int('sampleCount', '箇所')}
          </div>
          <div className="form fit">
            <label>試験1 箇所数</label>
            {int('test1Count', '箇所')}
            <label>試験2 箇所数</label>
            {int('test2Count', '箇所')}
            <label>一軸圧縮試験 検体数</label>
            {int('ucsCount', '検体')}
            <label>比抵抗測定 箇所数</label>
            {int('resistCount', '箇所')}
            <label>諸経費率</label>
            <NumInput value={p.overheadRate} scale={100} digits={2} suffix="％" readOnly={readOnly} onChange={(v) => setParam('overheadRate', v ?? 0)} />
            <label className="req strong">GT NET</label>
            <div>
              <NumInput
                value={p.gtNet || null}
                digits={0}
                suffix="円"
                className="strong"
                readOnly={readOnly}
                error={errors['params.gtNet']}
                onChange={(v) => setParam('gtNet', v ?? 0)}
              />
              <ErrorText error={errors['params.gtNet']} />
            </div>
          </div>
        </div>
      </div>
      <div className="card">
        <h2 style={{ marginTop: 0 }}>内訳明細書（原価：グランドテック → {input.basic.costAddressee}）</h2>
        <LinesTable lines={result.cost.lines} total={result.cost.total} highlight={['ADJUST']} />
      </div>
    </>
  );
}
