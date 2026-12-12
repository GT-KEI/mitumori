'use client';
import type { EstimateLine } from '@/lib/calc/types';
import { qty, yen } from '@/lib/format';

/** 内訳書の表（画面用。数量0の行も表示する） */
export function LinesTable({ lines, total, highlight = [] }: { lines: EstimateLine[]; total: number; highlight?: string[] }) {
  return (
    <table className="grid">
      <thead>
        <tr>
          <th>名称</th>
          <th>仕様</th>
          <th>単位</th>
          <th>数量</th>
          <th>単価</th>
          <th>金額</th>
          <th>備考</th>
        </tr>
      </thead>
      <tbody>
        {lines.map((l) => (
          <tr key={l.key} className={highlight.includes(l.key) ? 'highlight' : ''}>
            <td>{l.name}</td>
            <td>{l.spec}</td>
            <td className="c">{l.unit}</td>
            <td className="r">{qty(l.qty)}</td>
            <td className="r">{yen(l.unitPrice)}</td>
            <td className="r" style={l.amount < 0 ? { color: 'var(--danger)' } : undefined}>
              {yen(l.amount)}
            </td>
            <td>{l.remark}</td>
          </tr>
        ))}
        <tr className="total">
          <td colSpan={5} className="c">
            合計
          </td>
          <td className="r">{yen(total)}</td>
          <td></td>
        </tr>
      </tbody>
    </table>
  );
}
