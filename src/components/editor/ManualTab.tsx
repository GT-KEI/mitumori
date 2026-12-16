'use client';
import { MANUAL_KINDS, MAX_MANUAL_LINES, emptyManualLine } from '@/lib/calc/manual';
import type { ManualInput, ManualLineInput, ManualLineKind } from '@/lib/calc/types';
import { yen } from '@/lib/format';
import { ErrorText, IntInput, NumInput, Select, TextInput } from '../fields';
import type { TabProps } from './types';

const KINDS = Object.keys(MANUAL_KINDS) as ManualLineKind[];

/** 手入力用 ② 見積内訳（一般見積書ひな形の「見積明細書」と「見積書」の値引き・合計） */
export function ManualTab({ input, set, result, readOnly, errors }: TabProps) {
  const m = input.manual ?? { lines: [], discount: 0 };
  const res = result.manual;
  const edit = (fn: (x: ManualInput) => void) =>
    set((d) => {
      d.manual ??= { lines: [], discount: 0 };
      fn(d.manual);
    });
  const setLine = <K extends keyof ManualLineInput>(i: number, k: K, v: ManualLineInput[K]) => edit((x) => void (x.lines[i][k] = v));
  const move = (i: number, dir: -1 | 1) =>
    edit((x) => {
      const j = i + dir;
      if (j >= 0 && j < x.lines.length) [x.lines[i], x.lines[j]] = [x.lines[j], x.lines[i]];
    });
  const setKind = (i: number, kind: ManualLineKind) =>
    edit((x) => {
      const l = x.lines[i];
      // 明細以外は数量・単価・金額を持たない（見えない値が残らないように消す）
      x.lines[i] = kind === 'item' ? { ...l, kind } : { ...l, kind, unit: '', qty: null, unitPrice: null, amount: null };
    });
  const full = m.lines.length >= MAX_MANUAL_LINES;

  const row = (l: ManualLineInput, i: number) => {
    const err = (k: string) => errors[`manual.lines.${i}.${k}`];
    const isItem = l.kind === 'item';
    const isSum = l.kind === 'subtotal' || l.kind === 'running';
    const amount = res?.lines[i]?.amount ?? null;
    const text = (k: 'name' | 'spec' | 'unit' | 'remark', max: number) => (
      <TextInput value={l[k]} readOnly={readOnly} error={err(k)} maxLength={max} onChange={(v) => setLine(i, k, v)} />
    );
    return (
      <tr key={i} className={isSum ? 'total' : undefined}>
        <td>
          <Select value={l.kind} options={KINDS} labels={MANUAL_KINDS} disabled={readOnly} onChange={(v) => setKind(i, v)} />
        </td>
        <td colSpan={isItem ? 1 : 2}>{text('name', 100)}</td>
        {isItem && <td>{text('spec', 100)}</td>}
        {isItem ? (
          <>
            <td>
              <NumInput value={l.qty} digits={3} readOnly={readOnly} error={err('qty')} onChange={(v) => setLine(i, 'qty', v)} />
            </td>
            <td>{text('unit', 10)}</td>
            <td>
              <NumInput value={l.unitPrice} digits={0} readOnly={readOnly} error={err('unitPrice')} onChange={(v) => setLine(i, 'unitPrice', v)} />
            </td>
          </>
        ) : (
          <td colSpan={3} className="calc" />
        )}
        {isItem && l.unitPrice === null ? (
          <td>
            <NumInput value={l.amount} digits={0} readOnly={readOnly} error={err('amount')} onChange={(v) => setLine(i, 'amount', v)} />
          </td>
        ) : (
          <td className={`r calc ${isSum ? 'strong' : ''}`}>{yen(amount)}</td>
        )}
        <td>{text('remark', 100)}</td>
        {!readOnly && (
          <td className="c" style={{ whiteSpace: 'nowrap' }}>
            <button className="small" tabIndex={-1} title="上へ" onClick={() => move(i, -1)} disabled={i === 0}>
              ↑
            </button>{' '}
            <button className="small" tabIndex={-1} title="下へ" onClick={() => move(i, 1)} disabled={i === m.lines.length - 1}>
              ↓
            </button>{' '}
            <button className="small" tabIndex={-1} title="下に明細行を挿入" disabled={full} onClick={() => edit((x) => void x.lines.splice(i + 1, 0, emptyManualLine()))}>
              ＋
            </button>{' '}
            <button className="small danger" tabIndex={-1} onClick={() => edit((x) => void x.lines.splice(i, 1))}>
              削除
            </button>
          </td>
        )}
      </tr>
    );
  };

  return (
    <div className="card">
      <div className="toolbar" style={{ marginBottom: 8 }}>
        <h2 style={{ margin: 0 }}>内訳明細書</h2>
        <span className="muted" style={{ fontSize: 12 }}>
          金額＝数量×単価（円未満切り捨て）。単価が空なら金額を直接入力できます。小計＝前の小計より後の明細の合計、累計＝先頭からの明細の合計
        </span>
      </div>
      {errors['manual.lines'] && <div className="notice error">{errors['manual.lines']}</div>}
      <div style={{ overflowX: 'auto' }}>
        <table className="grid" style={{ minWidth: 1000 }}>
          <thead>
            <tr>
              <th style={{ width: 104 }}>種別</th>
              <th>名称</th>
              <th>仕様</th>
              <th style={{ width: 80 }}>数量</th>
              <th style={{ width: 64 }}>単位</th>
              <th style={{ width: 110 }}>単価</th>
              <th style={{ width: 120 }}>金額</th>
              <th style={{ width: 150 }}>備考</th>
              {!readOnly && <th style={{ width: 170 }}></th>}
            </tr>
          </thead>
          <tbody>
            {m.lines.map(row)}
            <tr className="highlight">
              <td colSpan={6} className="c">
                合計
              </td>
              <td className="r">{yen(res?.detailTotal)}</td>
              <td colSpan={readOnly ? 1 : 2} />
            </tr>
          </tbody>
        </table>
      </div>
      {!readOnly && (
        <div className="toolbar" style={{ marginTop: 12 }}>
          {KINDS.map((k) => (
            <button key={k} disabled={full} onClick={() => edit((x) => void x.lines.push(emptyManualLine(k)))}>
              ＋ {MANUAL_KINDS[k]}
            </button>
          ))}
        </div>
      )}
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
