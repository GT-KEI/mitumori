'use client';
import { CEMENT_SUBMIT_MARKUP } from '@/lib/calc/master';
import type { EstimateParams } from '@/lib/calc/types';
import { isFullResult } from '@/lib/estimate/view';
import { pct, qty, yen } from '@/lib/format';
import { NumInput } from '../fields';
import { LinesTable } from './LinesTable';
import type { TabProps } from './types';

/** ④ 見積内訳（客先用）：見積 96〜127行、N96:R110（viewer には出さない） */
export function RateTab({ input, set, result, readOnly, errors }: TabProps) {
  const p = input.params;
  const setParam = <K extends keyof EstimateParams>(k: K, v: EstimateParams[K]) => set((d) => void (d.params[k] = v));
  if (!isFullResult(result)) return null;
  const s = result.submit;
  const pr = result.profit;
  // 固化材 提出単価の目安＝③の固化材費の単価＋3,000円
  const cementCost = result.cost.lines.find((l) => l.key === 'CEMENT')?.unitPrice ?? 0;
  const cementSuggest = cementCost + CEMENT_SUBMIT_MARKUP;

  return (
    <>
      <div className="row-gap">
        <div className="card" style={{ flex: '1 1 360px' }}>
          <h2 style={{ marginTop: 0 }}>掛率・提出単価</h2>
          <div className="form fit">
            <label>グランドテック掛率</label>
            <NumInput value={p.gtRate} scale={100} digits={2} suffix="％" readOnly={readOnly} error={errors['params.gtRate']} onChange={(v) => setParam('gtRate', v ?? 0)} />
            <label>遠藤ソイル掛率</label>
            <NumInput value={p.endoRate} scale={100} digits={2} suffix="％" readOnly={readOnly} error={errors['params.endoRate']} onChange={(v) => setParam('endoRate', v ?? 0)} />
            <label>取決予想率</label>
            <NumInput value={p.agreedRate} scale={100} digits={2} suffix="％" readOnly={readOnly} onChange={(v) => setParam('agreedRate', v ?? 0)} />
            <label>固化材 提出単価</label>
            <NumInput value={p.cementSubmitPrice} digits={0} suffix="円/t" readOnly={readOnly} onChange={(v) => setParam('cementSubmitPrice', v ?? 0)} />
          </div>
          <p className="muted" style={{ fontSize: 12, marginBottom: 0 }}>
            固化材 提出単価＝③の固化材費の単価 {yen(cementCost)} 円＋{yen(CEMENT_SUBMIT_MARKUP)} 円＝{yen(cementSuggest)} 円/t
            {!readOnly && p.cementSubmitPrice !== cementSuggest && (
              <button className="small" style={{ marginLeft: 8 }} onClick={() => setParam('cementSubmitPrice', cementSuggest)}>
                この値にする
              </button>
            )}
          </p>
        </div>
        <div className="card" style={{ flex: '1 1 360px' }}>
          <h2 style={{ marginTop: 0 }}>提出額</h2>
          <table className="grid">
            <tbody>
              <tr><th>係数（INT(100÷グランドテック掛率)÷100）</th><td className="r calc">{qty(s.coefficient)}</td></tr>
              <tr><th>提出上代（GT NET × 係数）</th><td className="r calc strong">{yen(s.listPrice)}</td></tr>
              <tr><th>固化材 原価比（参考）</th><td className="r calc">{qty(s.cementRatio)}</td></tr>
              <tr><th>係数どおりの場合との差額（参考）</th><td className="r calc">{yen(s.cementDiff)}</td></tr>
              <tr><th>明細行合計</th><td className="r calc">{yen(s.detailTotal)}</td></tr>
              <tr><th>残額（技術管理費＋諸経費）</th><td className="r calc">{yen(s.remainder)}</td></tr>
            </tbody>
          </table>
        </div>
        <div className="card" style={{ flex: '1 1 360px' }}>
          <h2 style={{ marginTop: 0 }}>利益管理（社内用）</h2>
          <table className="grid">
            <tbody>
              <tr><th>遠藤ソイル NET</th><td className="r calc">{yen(pr.endoNet)}</td><td></td></tr>
              <tr><th>GT NET</th><td className="r calc">{yen(result.cost.total)}</td><td></td></tr>
              <tr><th>利益</th><td className="r calc strong">{yen(pr.profit)}</td><td className="r calc">{pct(pr.profitRate)}</td></tr>
              <tr><th>取決予想額</th><td className="r calc">{yen(pr.agreedAmount)}</td><td></td></tr>
              <tr><th>最終利益</th><td className="r calc strong">{yen(pr.finalProfit)}</td><td className="r calc">{pct(pr.finalProfitRate)}</td></tr>
            </tbody>
          </table>
        </div>
      </div>
      <div className="card">
        <h2 style={{ marginTop: 0 }}>内訳明細書（提出：遠藤ソイル → {input.basic.customerName || '客先'}）</h2>
        <LinesTable lines={s.lines} total={s.total} highlight={['CEMENT']} />
      </div>
    </>
  );
}
