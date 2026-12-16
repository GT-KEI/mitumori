'use client';
import { MANUAL_KINDS, MANUAL_PAGE_LINES, MAX_MANUAL_LINES, emptyManualLine } from '@/lib/calc/manual';
import type { ManualLineInput, ManualLineKind, ManualResult } from '@/lib/calc/types';
import { yen } from '@/lib/format';
import { NumInput, Select, TextInput } from './fields';

const KINDS = Object.keys(MANUAL_KINDS) as ManualLineKind[];

interface Props {
  lines: ManualLineInput[];
  result?: ManualResult;
  readOnly?: boolean;
  /** "行番号.項目" → メッセージ */
  error?: (key: string) => string | undefined;
  /** 行の配列を直接書き換える関数を受け取る */
  edit: (fn: (lines: ManualLineInput[]) => void) => void;
}

/** 内訳明細書の入力表（見積の「② 見積内訳」とマスタ「内訳明細書」で共用） */
export function ManualLinesTable({ lines, result: res, readOnly, error, edit }: Props) {
  const setLine = <K extends keyof ManualLineInput>(i: number, k: K, v: ManualLineInput[K]) => edit((x) => void (x[i][k] = v));
  const move = (i: number, dir: -1 | 1) =>
    edit((x) => {
      const j = i + dir;
      if (j >= 0 && j < x.length) [x[i], x[j]] = [x[j], x[i]];
    });
  const setKind = (i: number, kind: ManualLineKind) =>
    edit((x) => {
      const l = x[i];
      // 明細以外は数量・単価・金額を持たない（見えない値が残らないように消す）
      x[i] = kind === 'item' ? { ...l, kind } : { ...l, kind, unit: '', qty: null, unitPrice: null, amount: null };
    });
  const full = lines.length >= MAX_MANUAL_LINES;

  const row = (l: ManualLineInput, i: number) => {
    const err = (k: string) => error?.(`${i}.${k}`);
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
            <button className="small" tabIndex={-1} title="下へ" onClick={() => move(i, 1)} disabled={i === lines.length - 1}>
              ↓
            </button>{' '}
            <button className="small" tabIndex={-1} title="下に明細行を挿入" disabled={full} onClick={() => edit((x) => void x.splice(i + 1, 0, emptyManualLine()))}>
              ＋
            </button>{' '}
            <button className="small danger" tabIndex={-1} onClick={() => edit((x) => void x.splice(i, 1))}>
              削除
            </button>
          </td>
        )}
      </tr>
    );
  };

  return (
    <>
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
            {lines.map(row)}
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
            <button key={k} disabled={full} onClick={() => edit((x) => void x.push(emptyManualLine(k)))}>
              ＋ {MANUAL_KINDS[k]}
            </button>
          ))}
          <span className="muted" style={{ fontSize: 12 }}>
            {lines.length}行／最大{MAX_MANUAL_LINES}行（帳票は{MANUAL_PAGE_LINES}行ごとに1ページ）
          </span>
        </div>
      )}
    </>
  );
}
