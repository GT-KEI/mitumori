'use client';
import { MAX_ROWS, emptyRow } from '@/lib/calc/defaults';
import { qty, yen } from '@/lib/format';
import { NumInput, TextInput } from '../fields';
import type { TabProps } from './types';
import type { EstimateParams, QuantityRowInput } from '@/lib/calc/types';

/** ② 数量算定（数量算定表）。手入力用では任意の入力で、見積内訳の金額には使わない */
export function QuantityTab({ input, set, result, master, readOnly, errors }: TabProps) {
  const q = result.quantity;
  const p = input.params;
  const diameters = master?.unitPrices.map((u) => u.diameterMm) ?? [];
  const rowErr = (i: number, f: keyof QuantityRowInput) => errors[`rows.${i}.${f}`];
  const setRow = <K extends keyof QuantityRowInput>(i: number, k: K, v: QuantityRowInput[K]) =>
    set((d) => void (d.rows[i][k] = v));
  const setParam = <K extends keyof EstimateParams>(k: K, v: EstimateParams[K]) => set((d) => void (d.params[k] = v));
  /** 日数欄：小数2桁まで */
  const day = (k: 'improveDays' | 'setupDays' | 'testPileDays' | 'removalDays') => (
    <NumInput
      value={p[k]}
      digits={2}
      suffix="日"
      readOnly={readOnly}
      error={errors[`params.${k}`]}
      onChange={(v) => setParam(k, v ?? 0)}
    />
  );

  return (
    <>
      <div className="card">
        <h2 style={{ marginTop: 0 }}>数量算定明細（最大{MAX_ROWS}行）</h2>
        {input.format === 'manual' && (
          <p className="muted" style={{ fontSize: 12 }}>
            数量の計算用です。見積内訳の数量・金額には反映されません。使わないときは空欄のままで保存できます。
          </p>
        )}
        {errors.rows && <div className="notice error">{errors.rows}</div>}
        <table className="grid">
          <thead>
            <tr>
              <th>No</th>
              <th>施工箇所</th>
              <th style={{ minWidth: 96 }}>改良径 φ</th>
              <th style={{ minWidth: 72 }}>本数</th>
              <th>削孔長(m/本)</th>
              <th>改良長(m/本)</th>
              <th>空堀長(m/本)</th>
              <th>削孔長(総m)</th>
              <th>改良長(総m)</th>
              <th>空堀長(総m)</th>
              <th>添加量 kg/m³</th>
              <th>改良土量 m³</th>
              <th>固化材(kg/本)</th>
              <th>固化材総量(kg)</th>
              <th>備考</th>
              {!readOnly && <th></th>}
            </tr>
          </thead>
          <tbody>
            {input.rows.map((r, i) => {
              const rr = q.rows[i];
              const show = rr?.active;
              return (
                <tr key={i}>
                  <td className="c">{i + 1}</td>
                  <td>
                    <TextInput value={r.location} readOnly={readOnly} onChange={(v) => setRow(i, 'location', v)} />
                  </td>
                  <td>
                    {readOnly || !master ? (
                      <input readOnly value={r.diameterMm ?? ''} className="num" />
                    ) : (
                      <select
                        value={r.diameterMm ?? ''}
                        className={rowErr(i, 'diameterMm') ? 'err-field' : ''}
                        onChange={(e) => setRow(i, 'diameterMm', e.target.value ? Number(e.target.value) : null)}
                      >
                        <option value="">—</option>
                        {diameters.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    )}
                  </td>
                  <td>
                    <NumInput value={r.piles} digits={0} readOnly={readOnly} error={rowErr(i, 'piles')} onChange={(v) => setRow(i, 'piles', v)} />
                  </td>
                  <td>
                    <NumInput value={r.drillLenM} digits={3} readOnly={readOnly} error={rowErr(i, 'drillLenM')} onChange={(v) => setRow(i, 'drillLenM', v)} />
                  </td>
                  <td>
                    <NumInput value={r.improveLenM} digits={3} readOnly={readOnly} error={rowErr(i, 'improveLenM')} onChange={(v) => setRow(i, 'improveLenM', v)} />
                  </td>
                  <td className="r calc">{show && rr.emptyLen1 !== 0 ? qty(rr.emptyLen1, 3) : ''}</td>
                  <td className="r calc">{show ? qty(rr.drillTotal, 3) : ''}</td>
                  <td className="r calc">{show ? qty(rr.improveTotal, 3) : ''}</td>
                  <td className="r calc">{show && rr.emptyTotal !== 0 ? qty(rr.emptyTotal, 3) : ''}</td>
                  <td>
                    <NumInput value={r.additiveKgM3} digits={0} readOnly={readOnly} error={rowErr(i, 'additiveKgM3')} onChange={(v) => setRow(i, 'additiveKgM3', v)} />
                  </td>
                  <td className="r calc">{show ? qty(rr.soilVolume, 3) : ''}</td>
                  <td className="r calc">{show ? qty(rr.cementPerPileKg, 1) : ''}</td>
                  <td className="r calc">{show ? qty(rr.cementTotalKg, 1) : ''}</td>
                  <td>
                    <TextInput value={r.note} readOnly={readOnly} onChange={(v) => setRow(i, 'note', v)} />
                  </td>
                  {!readOnly && (
                    <td className="c">
                      <button className="small danger" tabIndex={-1} onClick={() => set((d) => void d.rows.splice(i, 1))} disabled={input.rows.length <= 1}>
                        削除
                      </button>
                    </td>
                  )}
                </tr>
              );
            })}
            <tr className="total">
              <td colSpan={11} className="r">
                計
              </td>
              <td className="r">{qty(q.soilVolumeTotal, 3)}</td>
              <td></td>
              <td className="r">{qty(q.cementKgTotal, 1)}</td>
              <td colSpan={readOnly ? 1 : 2}></td>
            </tr>
          </tbody>
        </table>
        {!readOnly && (
          <div style={{ marginTop: 8 }}>
            <button onClick={() => set((d) => void d.rows.push(emptyRow()))} disabled={input.rows.length >= MAX_ROWS}>
              ＋ 行を追加
            </button>
          </div>
        )}
      </div>

      <div className="row-gap">
        <div className="card" style={{ flex: '1 1 420px' }}>
          <h2 style={{ marginTop: 0 }}>集計条件</h2>
          <div className="form fit">
            <label>残土率（想定）</label>
            <NumInput value={p.soilRatio} scale={100} digits={2} suffix="％" readOnly={readOnly} onChange={(v) => setParam('soilRatio', v ?? 0)} />
            <label>固化材ロス率</label>
            <NumInput value={p.lossRatio} scale={100} digits={2} suffix="％" readOnly={readOnly} onChange={(v) => setParam('lossRatio', v ?? 0)} />
            <label>W/C（水セメント比）</label>
            <NumInput value={p.wcRatio} scale={100} digits={2} suffix="％" readOnly={readOnly} onChange={(v) => setParam('wcRatio', v ?? 0)} />
            <label>改良日数</label>
            {day('improveDays')}
            <label>組立＋キャリブレーション</label>
            {day('setupDays')}
            <label>試験杭</label>
            {day('testPileDays')}
            <label>撤収作業</label>
            {day('removalDays')}
          </div>
          <p className="muted" style={{ fontSize: 12 }}>
            改良日数の目安：φ600まで120m/日、φ1000まで100m/日、φ1200まで80m/日、φ1200超40m/日
          </p>
        </div>

        <div className="card" style={{ flex: '1 1 320px' }}>
          <h2 style={{ marginTop: 0 }}>集計結果</h2>
          <table className="grid">
            <tbody>
              <tr><th>改良土総量</th><td className="r calc">{qty(q.soilVolumeTotal, 2)} m³</td></tr>
              <tr><th>予想残土総量</th><td className="r calc">{qty(q.residualSoil, 2)} m³</td></tr>
              <tr><th>使用固化材量(ロスなし)</th><td className="r calc">{qty(q.cementKgTotal, 1)} kg</td></tr>
              <tr><th>使用固化材量(ロス込み)</th><td className="r calc strong">{yen(q.cementTon)} t</td></tr>
              <tr><th>使用水量</th><td className="r calc">{qty(q.waterTotal, 1)} m³</td></tr>
              <tr><th>1日当たり使用水量</th><td className="r calc">{q.waterPerDay === null ? '—' : qty(q.waterPerDay, 1)} m³</td></tr>
              <tr><th>施工日数</th><td className="r calc strong">{qty(q.workDays, 2)} 日</td></tr>
            </tbody>
          </table>
        </div>

        <div className="card" style={{ flex: '1 1 320px' }}>
          <h2 style={{ marginTop: 0 }}>径別集計（参考）</h2>
          <table className="grid">
            <thead>
              <tr><th>φ</th><th>本数</th><th>削孔長(総m)</th><th>改良長(総m)</th></tr>
            </thead>
            <tbody>
              {q.byDiameter.map((x) => (
                <tr key={x.diameterMm}>
                  <td className="r">{x.diameterMm}</td>
                  <td className="r calc">{yen(x.piles)}</td>
                  <td className="r calc">{qty(x.drillTotal, 3)}</td>
                  <td className="r calc">{qty(x.improveTotal, 3)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
