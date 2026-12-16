'use client';
import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/client/api';
import { FORMAT_NAMES, METHOD0_NAMES, OPTIONS, STANDARD_METHOD1 } from '@/lib/calc/defaults';
import type { ManualMethod } from '@/lib/calc/types';

/** /api/methods の内容（src/lib/server/methods.ts の Methods） */
export interface Methods {
  method0: string;
  method2: string;
  manual: ManualMethod[];
}
/** orig＝読み込んだときの名称（追加した行は null）。サーバーが名称の修正と追加・削除を区別するために使う */
type Row = { orig: string | null; name: string };
type Group = Row & { methods: Row[] };

const rowOf = (name: string): Row => ({ orig: name, name });
const toGroups = (xs: ManualMethod[]): Group[] => xs.map((g) => ({ ...rowOf(g.name), methods: g.methods.map(rowOf) }));
const blankRow = (): Row => ({ orig: null, name: '' });

const move = <T,>(xs: T[], i: number, dir: -1 | 1) => {
  const j = i + dir;
  if (j >= 0 && j < xs.length) [xs[i], xs[j]] = [xs[j], xs[i]];
};

/** マスタ管理「工法表記」タブ：METHOD_0〜2。手入力の METHOD_1・METHOD_2 は追加・修正・削除できる */
export function MethodMaster({ isAdmin, data, onSaved }: { isAdmin: boolean; data: Methods; onSaved: (m: Methods) => void }) {
  const [method0, setMethod0] = useState(data.method0);
  const [method2, setMethod2] = useState(data.method2);
  const [groups, setGroups] = useState<Group[]>(() => toGroups(data.manual));
  const [msg, setMsg] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const savedText = useRef(false);

  // 保存・読み込み直しのあとは、その内容を表示する
  useEffect(() => {
    setMethod0(data.method0);
    setMethod2(data.method2);
    setGroups(toGroups(data.manual));
    if (!savedText.current) setMsg(null);
    savedText.current = false;
  }, [data]);

  const edit = (fn: (gs: Group[]) => void) =>
    setGroups((gs) => {
      const copy = structuredClone(gs);
      fn(copy);
      return copy;
    });

  const save = async () => {
    const deleted = data.manual.flatMap((g) => {
      const now = groups.find((x) => x.orig === g.name);
      if (!now) return [`・${g.name}（下の METHOD_2 もすべて）`];
      return g.methods.filter((m) => !now.methods.some((x) => x.orig === m)).map((m) => `・${g.name}／${m}`);
    });
    if (
      !confirm(
        '工法表記を保存しますか？\n保存済みの見積の工法は変わりません。' +
          (deleted.length ? `\n\n次の工法は削除され、新しい見積で選べなくなります。\n${deleted.join('\n')}` : ''),
      )
    )
      return;
    setBusy(true);
    setMsg(null);
    try {
      const r = await api<Methods>('/api/methods', { method: 'PUT', json: { base: data, method0, method2, manual: groups } });
      savedText.current = true;
      onSaved(r);
      setMsg({ kind: 'info', text: '保存しました' });
    } catch (e) {
      setMsg({ kind: 'error', text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const buttons = (what: string, i: number, n: number, onMove: (dir: -1 | 1) => void, onDelete: () => void) =>
    isAdmin && (
      <span className="method-buttons">
        <button className="small" aria-label={`${what}を上へ`} onClick={() => onMove(-1)} disabled={i === 0}>
          ↑
        </button>
        <button className="small" aria-label={`${what}を下へ`} onClick={() => onMove(1)} disabled={i === n - 1}>
          ↓
        </button>
        {/* 最後の1つは消せない（見積で選ぶものが無くなるため） */}
        <button className="small danger" aria-label={`${what}を削除`} onClick={onDelete} disabled={n === 1}>
          削除
        </button>
      </span>
    );

  return (
    <>
      {msg && <div className={`notice ${msg.kind}`}>{msg.text}</div>}
      <div className="card">
        <div className="form">
          <label htmlFor="method0">METHOD_0（見積の形式）</label>
          <div>
            <select id="method0" value={method0} disabled={!isAdmin} onChange={(e) => setMethod0(e.target.value)}>
              {OPTIONS.method0.map((o) => (
                <option key={o}>{o}</option>
              ))}
            </select>{' '}
            <span className="muted">新規作成で最初に選ばれる形式</span>
          </div>
        </div>
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>METHOD_0 が「{METHOD0_NAMES.standard}」の工法</h2>
        <div className="form">
          <span>METHOD_1（表紙の1行目）</span>
          <div>{STANDARD_METHOD1}</div>
          <label htmlFor="method2">METHOD_2（既定の工法）</label>
          <div>
            <select id="method2" value={method2} disabled={!isAdmin} style={{ maxWidth: '100%' }} onChange={(e) => setMethod2(e.target.value)}>
              {OPTIONS.methodName.map((o) => (
                <option key={o}>{o}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>METHOD_0 が「{METHOD0_NAMES.manual}」の工法</h2>
        <p className="muted" style={{ fontSize: 12 }}>
          {FORMAT_NAMES.manual}の見積では、METHOD_1 を選ぶと、その下の METHOD_2 を選べます。いちばん上が新規作成の既定です。
          名称を修正すると、登録済みの見積条件文・内訳明細書も新しい名称に引き継ぎます。
        </p>
        {groups.map((g, i) => (
          <div key={i} className="method-group">
            <div className="method-row">
              <label htmlFor={`m1-${i}`}>METHOD_1</label>
              <input id={`m1-${i}`} value={g.name} maxLength={100} readOnly={!isAdmin} onChange={(e) => edit((gs) => void (gs[i].name = e.target.value))} />
              {buttons('METHOD_1 ', i, groups.length, (d) => edit((gs) => move(gs, i, d)), () => edit((gs) => void gs.splice(i, 1)))}
            </div>
            {g.methods.map((m, j) => (
              <div key={j} className="method-row child">
                <label htmlFor={`m2-${i}-${j}`}>METHOD_2</label>
                <input
                  id={`m2-${i}-${j}`}
                  value={m.name}
                  maxLength={100}
                  readOnly={!isAdmin}
                  onChange={(e) => edit((gs) => void (gs[i].methods[j].name = e.target.value))}
                />
                {buttons('METHOD_2 ', j, g.methods.length, (d) => edit((gs) => move(gs[i].methods, j, d)), () => edit((gs) => void gs[i].methods.splice(j, 1)))}
              </div>
            ))}
            {isAdmin && (
              <div className="method-row child">
                <span />
                <span>
                  <button className="small" onClick={() => edit((gs) => void gs[i].methods.push(blankRow()))}>
                    ＋ METHOD_2 を追加
                  </button>
                </span>
              </div>
            )}
          </div>
        ))}
        {isAdmin && <button onClick={() => edit((gs) => void gs.push({ ...blankRow(), methods: [blankRow()] }))}>＋ METHOD_1 を追加</button>}
      </div>

      {isAdmin ? (
        <div className="toolbar">
          <span className="spacer" />
          <button className="primary" onClick={save} disabled={busy}>
            {busy ? '保存中…' : '保存'}
          </button>
        </div>
      ) : (
        <p className="muted">マスタの変更は管理者のみ行えます。</p>
      )}
    </>
  );
}
