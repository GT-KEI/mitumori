'use client';
import { circled } from '@/lib/format';
import { conditionsOf } from '@/lib/calc/master';
import type { TabProps } from './types';

/** ⑥ 見積条件（番号は自動採番） */
export function ConditionsTab({ input, set, master, readOnly }: TabProps) {
  const c = input.conditions;
  const initial = master ? conditionsOf(master, input.basic.methodName) : [];
  const move = (i: number, dir: -1 | 1) =>
    set((d) => {
      const j = i + dir;
      if (j < 0 || j >= d.conditions.length) return;
      [d.conditions[i], d.conditions[j]] = [d.conditions[j], d.conditions[i]];
    });

  return (
    <div className="card">
      {!readOnly && (
        <div className="toolbar">
          <button onClick={() => set((d) => void d.conditions.push(''))}>＋ 条件を追加</button>
          <button
            disabled={!initial.length}
            title={initial.length ? undefined : 'この工法の見積条件文はマスタに登録されていません'}
            onClick={() => {
              if (confirm(`見積条件をマスタの初期文${input.basic.methodName ? `（${input.basic.methodName}）` : ''}に戻しますか？（編集内容は失われます）`))
                set((d) => void (d.conditions = [...initial]));
            }}
          >
            マスタの初期文に戻す
          </button>
        </div>
      )}
      <table className="grid">
        <tbody>
          {c.map((text, i) => (
            <tr key={i}>
              <td className="c" style={{ width: 40 }}>
                {circled(i + 1)}
              </td>
              <td>
                <textarea
                  value={text}
                  readOnly={readOnly}
                  rows={Math.max(1, Math.ceil(text.length / 70))}
                  style={{ width: '100%', resize: 'vertical' }}
                  onChange={(e) => set((d) => void (d.conditions[i] = e.target.value))}
                />
              </td>
              {!readOnly && (
                <td className="c" style={{ width: 150, whiteSpace: 'nowrap' }}>
                  <button className="small" tabIndex={-1} onClick={() => move(i, -1)} disabled={i === 0}>
                    ↑
                  </button>{' '}
                  <button className="small" tabIndex={-1} onClick={() => move(i, 1)} disabled={i === c.length - 1}>
                    ↓
                  </button>{' '}
                  <button className="small danger" tabIndex={-1} onClick={() => set((d) => void d.conditions.splice(i, 1))}>
                    削除
                  </button>
                </td>
              )}
            </tr>
          ))}
          {!c.length && (
            <tr>
              <td className="c muted">見積条件がありません</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
