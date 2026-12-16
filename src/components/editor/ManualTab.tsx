'use client';
import { useState } from 'react';
import { isBlankManual } from '@/lib/calc/manual';
import type { ManualInput } from '@/lib/calc/types';
import { api } from '@/lib/client/api';
import { useMe } from '@/lib/client/useMe';
import { todayIso, yen } from '@/lib/format';
import { ErrorText, IntInput } from '../fields';
import { ManualLinesTable } from '../ManualLinesTable';
import type { TabProps } from './types';

/** 手入力用 ③ 見積内訳（一般見積書ひな形の「見積明細書」と「見積書」の値引き・合計） */
export function ManualTab({ input, set, result, readOnly, errors }: TabProps) {
  const m = input.manual ?? { lines: [], discount: 0 };
  const res = result.manual;
  const edit = (fn: (x: ManualInput) => void) =>
    set((d) => {
      d.manual ??= { lines: [], discount: 0 };
      fn(d.manual);
    });

  // マスタの変更は管理者だけ（サーバー側でも確認する）
  const isAdmin = useMe()?.role === 'admin';
  const { method1Name: method1, methodName: method } = input.basic;
  const label = `${method1}／${method}`;
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);
  /** 画面の内訳を、今日の適用でマスタ「内訳明細書」（この見積の工法）に登録する */
  const saveToMaster = async () => {
    if (!method1 || !method) {
      setMsg({ kind: 'error', text: '①基本情報で工法説明1・工法説明2を選んでください' });
      return;
    }
    if (isBlankManual(m.lines)) {
      setMsg({ kind: 'error', text: '内訳が空欄です。入力してから保存してください' });
      return;
    }
    const validFrom = todayIso();
    if (
      !confirm(
        `今の内訳（${m.lines.length}行）を、マスタの内訳明細書「${label}」として保存しますか？\n\n` +
          `数量・単価・金額も保存されます（値引きは保存されません）。\n適用開始日は ${validFrom} です。同じ日の登録があれば置き換えます。`,
      )
    )
      return;
    setSaving(true);
    setMsg(null);
    try {
      await api('/api/masters/manual-line', { method: 'PUT', json: { validFrom, format: 'manual', method1, method, items: m.lines } });
      setMsg({ kind: 'info', text: `マスタの内訳明細書「${label}」に保存しました。これから新規作成する見積で、この工法のときに初期表示されます（この見積の保存は別に行ってください）` });
    } catch (e) {
      setMsg({ kind: 'error', text: (e as Error).message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="card">
      <div className="toolbar" style={{ marginBottom: 8 }}>
        <h2 style={{ margin: 0 }}>内訳明細書</h2>
        <span className="muted" style={{ fontSize: 12 }}>
          金額＝数量×単価（円未満切り捨て）。単価が空なら金額を直接入力できます。小計＝前の小計より後の明細の合計、累計＝先頭からの明細の合計
        </span>
        <span className="spacer" />
        {isAdmin && !readOnly && (
          <button onClick={saveToMaster} disabled={saving} style={{ whiteSpace: 'nowrap' }}>
            {saving ? '保存中…' : 'マスタの内訳明細書に保存'}
          </button>
        )}
      </div>
      {msg && <div className={`notice ${msg.kind}`}>{msg.text}</div>}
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
