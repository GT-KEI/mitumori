'use client';
import { useMemo } from 'react';
import {
  COST_SHEET_ROWS,
  GT_FACTOR,
  MAX_COST_COLUMNS,
  calcCostSheet,
  emptyCostColumn,
  type CostSheetRowDef,
  type CostSheetValues,
} from '@/lib/calc/costSheet';
import type { CostSheetColumn } from '@/lib/calc/types';
import { qty, yen } from '@/lib/format';
import { NumInput, TextInput } from '../fields';
import type { TabProps } from './types';

/** 計算値の表示（一日当りは 0 日のとき「—」） */
function show(v: CostSheetValues, r: CostSheetRowDef) {
  const x = v[r.value!];
  if (x === null) return '—';
  return r.digits ? qty(x, r.digits) : yen(Math.round(x));
}

/** 原価計算（GT⇔ES見積形式は③、手入力用は④。報国⇔GT 原価）。社内用。1列＝1回の取決め、右端が合計 */
export function CostSheetTab({ input, set, readOnly, errors }: TabProps) {
  const cols = useMemo(() => input.costSheet ?? [], [input.costSheet]);
  const res = useMemo(() => calcCostSheet(cols), [cols]);
  const setCol = <K extends keyof CostSheetColumn>(i: number, k: K, v: CostSheetColumn[K]) =>
    set((d) => {
      d.costSheet ??= [];
      d.costSheet[i][k] = v;
    });
  const addCol = () =>
    set((d) => {
      d.costSheet ??= [];
      d.costSheet.push(emptyCostColumn());
    });
  const delCol = (i: number) => set((d) => void d.costSheet?.splice(i, 1));

  const cell = (r: CostSheetRowDef, i: number) => {
    const c = cols[i];
    const err = r.input ? errors[`costSheet.${i}.${r.input}`] : undefined;
    if (r.input === 'note') {
      return (
        <td key={i}>
          <TextInput value={c.note ?? ''} readOnly={readOnly} error={err} maxLength={100} onChange={(v) => setCol(i, 'note', v)} />
        </td>
      );
    }
    if (r.input === 'agreedDate') {
      return (
        <td key={i}>
          <input type="date" value={c.agreedDate} readOnly={readOnly} onChange={(e) => setCol(i, 'agreedDate', e.target.value)} />
        </td>
      );
    }
    if (r.input) {
      const k = r.input as Exclude<keyof CostSheetColumn, 'agreedDate' | 'note'>;
      return (
        <td key={i}>
          <NumInput value={c[k]} digits={r.digits ?? 0} readOnly={readOnly} error={err} onChange={(v) => setCol(i, k, v)} />
        </td>
      );
    }
    return (
      <td key={i} className={`r calc ${r.strong ? 'strong' : ''}`}>
        {show(res.columns[i], r)}
      </td>
    );
  };

  return (
    <div className="card">
      <div className="toolbar" style={{ marginBottom: 8 }}>
        <h2 style={{ margin: 0 }}>原価計算</h2>
        <span className="muted" style={{ fontSize: 12 }}>
          金額は円。1列＝1回の取決め。グランドテック分＝INT(GI/日 単価 × 施工日数 × {GT_FACTOR})、一日当り＝外注先利益 ÷ グランドテックの施工日数
        </span>
        <span className="spacer" />
        {!readOnly && (
          <button onClick={addCol} disabled={cols.length >= MAX_COST_COLUMNS}>
            ＋ 列を追加
          </button>
        )}
      </div>
      {errors['costSheet'] && <div className="notice error">{errors['costSheet']}</div>}
      {cols.length === 0 ? (
        <p className="muted">列がありません。{!readOnly && '「＋ 列を追加」で入力欄を作ってください。'}</p>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table className="grid" style={{ width: 'auto' }}>
            <thead>
              <tr>
                <th style={{ minWidth: 110 }}>項目</th>
                <th>単位</th>
                {cols.map((_, i) => (
                  <th key={i} style={{ minWidth: 130 }}>
                    {i + 1}
                    {!readOnly && (
                      <button
                        className="small danger"
                        style={{ marginLeft: 8 }}
                        tabIndex={-1}
                        onClick={() => {
                          if (confirm(`${i + 1}列目を削除しますか？`)) delCol(i);
                        }}
                      >
                        削除
                      </button>
                    )}
                  </th>
                ))}
                <th style={{ minWidth: 120 }}>合計</th>
              </tr>
            </thead>
            <tbody>
              {COST_SHEET_ROWS.flatMap((r) => [
                ...(r.section
                  ? [
                      <tr key={`s-${r.section}`}>
                        <th colSpan={cols.length + 3} style={{ textAlign: 'left' }}>
                          {r.section}
                        </th>
                      </tr>,
                    ]
                  : []),
                <tr key={`${r.section ?? ''}${r.label}`} className={r.strong ? 'highlight' : undefined}>
                  <th style={{ textAlign: 'left' }}>{r.label}</th>
                  <td className="c muted">{r.unit ?? ''}</td>
                  {cols.map((_, i) => cell(r, i))}
                  <td className={`r calc ${r.strong ? 'strong' : ''}`}>{r.value ? show(res.total, r) : 'ー'}</td>
                </tr>,
              ])}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
