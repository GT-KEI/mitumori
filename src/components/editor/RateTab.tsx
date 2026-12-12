'use client';
import { CEMENT_SUBMIT_MARKUP } from '@/lib/calc/master';
import type { EstimateParams } from '@/lib/calc/types';
import { isFullResult } from '@/lib/estimate/view';
import { pct, qty, yen } from '@/lib/format';
import { NumInput } from '../fields';
import { LinesTable } from './LinesTable';
import type { TabProps } from './types';

/** ⑤ 見積内訳（客先用）：見積 96〜127行、N96:R110（viewer には出さない） */
export function RateTab({ input, set, result, readOnly, errors }: TabProps) {
  const p = input.params;
  const setParam = <K extends keyof EstimateParams>(k: K, v: EstimateParams[K]) => set((d) => void (d.params[k] = v));
  if (!isFullResult(result)) return null;
  const s = result.submit;
  const pr = result.profit;
  // 固化材 提出単価＝④の固化材費の単価＋4,000円（計算で決まる。入力不可）
  const cementCost = result.cost.lines.find((l) => l.key === 'CEMENT')?.unitPrice ?? 0;
  const cementSubmit = s.lines.find((l) => l.key === 'CEMENT')?.unitPrice ?? cementCost + CEMENT_SUBMIT_MARKUP;

  return (
    <>
      <div className="row-gap">
        <div className="card" style={{ flex: '1 1 360px' }}>
          <h2 style={{ marginTop: 0 }}>内訳設定</h2>
          <div className="form fit">
            <label>グランドテック掛率</label>
            <NumInput value={p.gtRate} scale={100} digits={2} suffix="％" readOnly={readOnly} error={errors['params.gtRate']} onChange={(v) => setParam('gtRate', v ?? 0)} />
            <label>遠藤ソイル掛率</label>
            <NumInput value={p.endoRate} scale={100} digits={2} suffix="％" readOnly={readOnly} error={errors['params.endoRate']} onChange={(v) => setParam('endoRate', v ?? 0)} />
            <label>取決予想率</label>
            <NumInput value={p.agreedRate} scale={100} digits={2} suffix="％" readOnly={readOnly} onChange={(v) => setParam('agreedRate', v ?? 0)} />
            <label>固化材 提出単価</label>
            <NumInput value={cementSubmit} digits={0} suffix="円/t" readOnly onChange={() => {}} />
          </div>
          <p className="muted" style={{ fontSize: 12, marginBottom: 0 }}>
            固化材 提出単価＝④の固化材費の単価 {yen(cementCost)} 円＋{yen(CEMENT_SUBMIT_MARKUP)} 円（自動計算）
          </p>
        </div>
        <div className="card" style={{ flex: '1 1 360px' }}>
          <h2 style={{ marginTop: 0 }}>内訳作成の条件</h2>
          <table className="grid">
            <tbody>
              <tr><th>変換率(グランドテック→遠藤ソイル)</th><td className="r calc">{qty(s.coefficient * 100, 2)}％</td></tr>
              <tr><th>上代価格（グランドテックNET × 変換率）</th><td className="r calc strong">{yen(s.listPrice)} 円</td></tr>
              <tr><th>固化材 原価率（参考）</th><td className="r calc">{qty(s.cementRatio * 100, 2)}％</td></tr>
              <tr><th>変換率どおりの場合との差額（参考）</th><td className="r calc">{yen(s.cementDiff)} 円</td></tr>
              <tr><th>明細合計</th><td className="r calc">{yen(s.detailTotal)} 円</td></tr>
              <tr><th>残額（技術管理費＋諸経費）</th><td className="r calc">{yen(s.remainder)} 円</td></tr>
            </tbody>
          </table>
        </div>
        <div className="card" style={{ flex: '1 1 360px' }}>
          <h2 style={{ marginTop: 0 }}>NET管理</h2>
          <table className="grid">
            <tbody>
              <tr><th>グランドテックNET</th><td className="r calc">{yen(result.cost.total)} 円</td><td></td></tr>
              <tr><th>遠藤ソイル NET</th><td className="r calc">{yen(pr.endoNet)} 円</td><td></td></tr>
              <tr><th>遠藤ソイル利益</th><td className="r calc strong">{yen(pr.profit)} 円</td><td className="r calc">{pct(pr.profitRate)}</td></tr>
              <tr><th>取決予想金額</th><td className="r calc">{yen(pr.agreedAmount)} 円</td><td></td></tr>
              <tr><th>取決予想利益</th><td className="r calc strong">{yen(pr.finalProfit)} 円</td><td className="r calc">{pct(pr.finalProfitRate)}</td></tr>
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
