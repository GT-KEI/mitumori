'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '@/lib/client/api';
import { useMe } from '@/lib/client/useMe';
import { todayIso } from '@/lib/format';
import { NumInput } from '@/components/fields';
import { FORMAT_NAMES, METHOD1_NAMES, OPTIONS } from '@/lib/calc/defaults';
import { blankManualLines, calcManual } from '@/lib/calc/manual';
import type { EstimateFormat, ManualLineInput } from '@/lib/calc/types';
import { ManualLinesTable } from '@/components/ManualLinesTable';
import { StampMaster } from '@/components/StampMaster';
import { PersonStampMaster } from '@/components/PersonStampMaster';
import { parseConditionText, readText } from '@/lib/conditionText';

type Item = Record<string, string | number>;
type Col = {
  key: string;
  label: string;
  kind: 'num' | 'text' | 'textarea';
  width?: number;
  maxLines?: number;
  /** 行によって選択式にする（null なら自由入力） */
  choices?: (it: Item) => readonly string[] | null;
};

const DEFS: { type: string; name: string; cols: Col[]; blank: Item }[] = [
  {
    type: 'company',
    name: '会社情報・工法表記',
    cols: [
      { key: 'code', label: 'コード', kind: 'text', width: 130 },
      // METHOD_0（新規見積の既定の形式）・METHOD_1（鑑の工法表記1行目）・METHOD_2（鑑の工法表記2行目・新規見積の既定の工法）は選択式
      { key: 'name', label: '名称', kind: 'text', choices: (it) => (it.code === 'METHOD_0' || it.code === 'METHOD_1' ? OPTIONS.method1 : it.code === 'METHOD_2' ? OPTIONS.methodName : null) },
      { key: 'address', label: '住所（2行まで。Enterで改行）', kind: 'textarea', maxLines: 2 },
      { key: 'tel', label: 'TEL', kind: 'text', width: 130 },
      { key: 'fax', label: 'FAX', kind: 'text', width: 130 },
    ],
    blank: { code: '', name: '', address: '', tel: '', fax: '' },
  },
  {
    type: 'unit-price',
    name: '施工単価',
    cols: [
      { key: 'diameterMm', label: '改良径 φ(mm)', kind: 'num', width: 120 },
      { key: 'improvePrice', label: '改良単価(円/m)', kind: 'num' },
      { key: 'emptyPrice', label: '空堀単価(円/m)', kind: 'num' },
      { key: 'headPrice', label: '杭頭処理単価(円/本)', kind: 'num' },
    ],
    blank: { diameterMm: 0, improvePrice: 0, emptyPrice: 0, headPrice: 0 },
  },
  {
    type: 'machine',
    name: '施工機',
    cols: [
      { key: 'code', label: '施工機', kind: 'text', width: 120 },
      { key: 'transportFee', label: '回送費(円/回)', kind: 'num' },
      { key: 'assemblyFee', label: '組立解体費(円/回)', kind: 'num' },
      { key: 'dailyRate', label: '損料(円/日)', kind: 'num' },
    ],
    blank: { code: '', transportFee: 0, assemblyFee: 0, dailyRate: 0 },
  },
  {
    type: 'backhoe',
    name: 'バックホウ',
    cols: [
      { key: 'code', label: 'BH区分', kind: 'text', width: 120 },
      { key: 'transportFee', label: '回送費(円)', kind: 'num' },
      { key: 'dailyRate', label: '損料(円/日)', kind: 'num' },
    ],
    blank: { code: '', transportFee: 0, dailyRate: 0 },
  },
  {
    type: 'test-price',
    name: '試験・諸単価',
    cols: [
      { key: 'code', label: 'コード', kind: 'text', width: 170 },
      { key: 'name', label: '名称', kind: 'text' },
      { key: 'price', label: '単価（率）', kind: 'num' },
      { key: 'unit', label: '単位', kind: 'text', width: 80 },
    ],
    blank: { code: '', name: '', price: 0, unit: '' },
  },
  {
    type: 'condition-template',
    name: '見積条件文',
    cols: [{ key: 'text', label: '条件文（番号は自動採番）', kind: 'textarea' }],
    blank: { text: '' },
  },
  // 内訳明細書は見積の「② 見積内訳」と同じ表で入力する（cols は使わない）
  { type: 'manual-line', name: '内訳明細書', cols: [], blank: {} },
];

/** 見積条件文・内訳明細書の区分（METHOD_0 × METHOD_2）。内訳明細書は手入力の区分だけ使う */
type CondSet = { key: string; format: EstimateFormat; method: string; label: string };
const COND_SETS: CondSet[] = [
  ...OPTIONS.methodName.map((m) => ({ key: `standard:${m}`, format: 'standard' as const, method: m, label: m })),
  ...OPTIONS.methodName.map((m) => ({ key: `manual:${m}`, format: 'manual' as const, method: m, label: `${METHOD1_NAMES.manual}：${m}` })),
];
const queryOf = (c: CondSet) => `&format=${c.format}&method=${encodeURIComponent(c.method)}`;

/** マスタを使う見積の形式ごとのタブ。見積条件文は形式ごとに別の内容なので両方に出す */
type GroupId = 'common' | EstimateFormat;
const GROUPS: { id: GroupId; name: string; types: string[] }[] = [
  { id: 'common', name: '共通', types: ['company', 'stamp', 'person_stamp'] },
  { id: 'standard', name: FORMAT_NAMES.standard, types: ['unit-price', 'machine', 'backhoe', 'test-price', 'condition-template'] },
  { id: 'manual', name: FORMAT_NAMES.manual, types: ['manual-line', 'condition-template'] },
];
const tabName = (type: string) => (type === 'stamp' ? '社印' : type === 'person_stamp' ? '担当者印' : DEFS.find((d) => d.type === type)!.name);

export default function MastersPage() {
  const me = useMe();
  const isAdmin = me?.role === 'admin';
  const [{ group, type }, setTab] = useState<{ group: GroupId; type: string }>({ group: 'common', type: 'company' });
  /** 社印・担当者印タブは単価系と作りが違う（適用開始日なし・画像）ので別コンポーネント */
  const isStamp = type === 'stamp' || type === 'person_stamp';
  const def = DEFS.find((d) => d.type === type) ?? DEFS[0];
  /** 見積条件文は METHOD_0（見積の形式）と METHOD_2（工法）ごとに、内訳明細書は手入力の METHOD_2 ごとに別々に登録する */
  const isLines = type === 'manual-line';
  const isCondition = type === 'condition-template';
  const hasSets = isCondition || isLines;
  const sets = COND_SETS.filter((c) => c.format === (group === 'manual' ? 'manual' : 'standard')); // METHOD_0 はタブの分類で決まる
  const [method, setMethod] = useState<string>(OPTIONS.methodName[0]);
  const cond = sets.find((c) => c.method === method) ?? sets[0];
  const condQuery = hasSets ? queryOf(cond) : '';
  const [items, setItems] = useState<Item[]>([]);
  const lines = items as unknown as ManualLineInput[]; // isLines のときだけ使う
  const linesResult = useMemo(() => (isLines ? calcManual({ lines: items as unknown as ManualLineInput[], discount: 0 }) : undefined), [isLines, items]);
  const loadSeq = useRef(0);
  const [current, setCurrent] = useState<string | null>(null);
  const [revisions, setRevisions] = useState<string[]>([]);
  const [viewDate, setViewDate] = useState(todayIso());
  const [validFrom, setValidFrom] = useState(todayIso());
  const [msg, setMsg] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);

  const load = useCallback(async () => {
    setMsg(null);
    const seq = ++loadSeq.current;
    if (type === 'stamp' || type === 'person_stamp') return;
    try {
      const r = await api<{ validFrom: string | null; items: Item[]; revisions: string[] }>(`/api/masters/${type}?date=${viewDate}${condQuery}`);
      if (seq !== loadSeq.current) return; // 読み込み中に別のタブ・区分へ移った
      setItems(type === 'manual-line' && !r.items.length ? (blankManualLines() as unknown as Item[]) : r.items);
      setCurrent(r.validFrom);
      setRevisions(r.revisions);
    } catch (e) {
      setMsg({ kind: 'error', text: (e as Error).message });
    }
  }, [type, viewDate, condQuery]);
  useEffect(() => {
    load();
  }, [load]);

  const setCell = (i: number, k: string, v: string | number) =>
    setItems((xs) => xs.map((x, j) => (j === i ? { ...x, [k]: v } : x)));

  const save = async () => {
    if (!confirm(`${validFrom} 適用の「${def.name}${hasSets ? `（${cond.label}）` : ''}」として保存しますか？\n同じ適用開始日の登録があれば置き換えます。保存済みの見積の金額は変わりません。`)) return;
    try {
      await api(`/api/masters/${type}`, { method: 'PUT', json: { validFrom, items, ...(hasSets ? { format: cond.format, method: cond.method } : {}) } });
      setViewDate(validFrom > todayIso() ? validFrom : todayIso());
      await load();
      setMsg({ kind: 'info', text: '保存しました' }); // load() が表示を消すので最後に出す
    } catch (e) {
      setMsg({ kind: 'error', text: (e as Error).message });
    }
  };

  // 内訳明細書：別の工法の内訳に置き換える（表示する日付で有効なもの）
  const copyLines = async (other: CondSet) => {
    try {
      const r = await api<{ items: Item[] }>(`/api/masters/manual-line?date=${viewDate}${queryOf(other)}`);
      if (!r.items.length) {
        setMsg({ kind: 'error', text: `「${other.method}」の内訳明細書は未登録です` });
        return;
      }
      if (!confirm(`今の表示を「${other.method}」の内訳（${r.items.length}行）に置き換えますか？`)) return;
      setItems(r.items.map(({ methodName: _m, sortNo: _s, ...x }) => x));
      setMsg({ kind: 'info', text: `「${other.method}」の${r.items.length}行を写しました。「保存」を押すと登録されます。` });
    } catch (e) {
      setMsg({ kind: 'error', text: (e as Error).message });
    }
  };

  // 見積条件文：別の区分の条件文を後ろに足す（表示する日付で有効なもの）
  const copyFromOther = async (other: CondSet) => {
    try {
      const r = await api<{ items: Item[] }>(`/api/masters/condition-template?date=${viewDate}${queryOf(other)}`);
      setItems((xs) => [...xs, ...r.items.map((x) => ({ text: String(x.text) }))]);
      setMsg({ kind: 'info', text: `「${other.label}」の${r.items.length}件を追加しました。「保存」を押すと登録されます。` });
    } catch (e) {
      setMsg({ kind: 'error', text: (e as Error).message });
    }
  };

  // 見積条件文：テキストファイルの1行＝1件で読み込む
  const textRef = useRef<HTMLInputElement>(null);
  const importText = async (file: File) => {
    const lines = parseConditionText(await readText(file));
    if (!lines.length) {
      setMsg({ kind: 'error', text: 'ファイルに条件文がありません' });
      return;
    }
    const replace =
      items.length > 0 &&
      confirm(`${lines.length}件の条件文を読み込みます。\n\n［OK］今の${items.length}件と置き換える\n［キャンセル］今の条件文の後ろに追加する`);
    const added = lines.map((text) => ({ text }));
    setItems((xs) => (replace ? added : [...xs, ...added]));
    setMsg({ kind: 'info', text: `${lines.length}件を${replace ? '置き換えで' : '追加で'}読み込みました。「保存」を押すと登録されます。` });
  };

  const recalcEmpty = () =>
    setItems((xs) =>
      xs.map((x) => (Number(x.diameterMm) > 600 ? { ...x, emptyPrice: (Number(x.improvePrice) * 3) / 4 } : x)),
    );

  const tabs = (
    <div className="tab-groups">
      {GROUPS.map((g) => (
        <div key={g.id} className="tab-group" role="group" aria-label={g.name}>
          <span className="tab-group-name">{g.name}</span>
          <div className="tabs">
            {g.types.map((t) => {
              const active = g.id === group && t === type;
              return (
                <button
                  key={t}
                  className={active ? 'active' : ''}
                  onClick={() => {
                    if (active) return;
                    setItems([]); // 前のタブの行を新しいタブの表で描かない
                    setTab({ group: g.id, type: t });
                  }}
                >
                  {tabName(t)}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );

  if (isStamp) {
    return (
      <main className="page">
        <h1>マスタ管理</h1>
        {tabs}
        {type === 'stamp' ? <StampMaster isAdmin={isAdmin} /> : <PersonStampMaster isAdmin={isAdmin} />}
      </main>
    );
  }

  return (
    <main className="page">
      <h1>マスタ管理</h1>
      {tabs}
      {hasSets && (
        <div className="toolbar">
          <span>選択1</span>
          <strong id="cond-format">{METHOD1_NAMES[cond.format]}</strong>
          <label htmlFor="cond-method">選択2</label>
          <select id="cond-method" value={cond.method} onChange={(e) => setMethod(e.target.value)}>
            {sets.map((c) => (
              <option key={c.key} value={c.method}>
                {c.method}
              </option>
            ))}
          </select>
          <span className="muted">{isLines ? '内訳は 選択2 ごとに別々に保存し、手入力用の新規作成時に初期表示します。' : '条件文は 選択1・選択2 ごとに別々に保存します。'}</span>
        </div>
      )}
      <div className="toolbar">
        <span>表示する日付</span>
        <input type="date" value={viewDate} onChange={(e) => setViewDate(e.target.value)} />
        <span className="muted">適用中：{current ?? '未登録'}</span>
        <span className="muted">登録済みの適用開始日：{revisions.join('、') || 'なし'}</span>
      </div>
      {msg && <div className={`notice ${msg.kind}`}>{msg.text}</div>}
      {type === 'company' && (
        <p className="muted" style={{ fontSize: 12 }}>
          METHOD_0 は新規作成の既定の形式です（{METHOD1_NAMES.standard}＝{FORMAT_NAMES.standard}、{METHOD1_NAMES.manual}＝{FORMAT_NAMES.manual}）。METHOD_1 は {FORMAT_NAMES.standard}の表紙の工法表記1行目、METHOD_2 は新規作成の既定の工法です。
        </p>
      )}
      {type === 'test-price' && (
        <p className="muted" style={{ fontSize: 12 }}>
          SUBMIT_TECH_RATIO は提出見積の残額のうち技術管理費に回す割合（0.6＝60％、残りは諸経費）です。
          <br />
          固化材単価（原価）は種類ごと：CEMENT＝六価クロム対応型固化材、CEMENT_ORG＝有機質土用固化材（CEMENT_ORG が無い場合は CEMENT の単価を使います）。
        </p>
      )}
      {isLines ? (
        <ManualLinesTable
          lines={lines}
          result={linesResult}
          readOnly={!isAdmin}
          edit={(fn) =>
            setItems((xs) => {
              const copy = xs.map((x) => ({ ...x }));
              fn(copy as unknown as ManualLineInput[]);
              return copy;
            })
          }
        />
      ) : (
      <table className="grid">
        <thead>
          <tr>
            {def.cols.map((c) => (
              <th key={c.key} style={c.width ? { width: c.width } : undefined}>
                {c.label}
              </th>
            ))}
            {isAdmin && <th style={{ width: 70 }}></th>}
          </tr>
        </thead>
        <tbody>
          {items.map((it, i) => (
            <tr key={i}>
              {def.cols.map((c) => (
                <td key={c.key}>
                  {c.kind === 'num' ? (
                    <NumInput value={Number(it[c.key])} readOnly={!isAdmin} onChange={(v) => setCell(i, c.key, v ?? 0)} />
                  ) : c.kind === 'textarea' ? (
                    <textarea
                      value={String(it[c.key] ?? '')}
                      readOnly={!isAdmin}
                      rows={2}
                      style={{ width: '100%' }}
                      onChange={(e) => {
                        const v = c.maxLines ? e.target.value.split('\n').slice(0, c.maxLines).join('\n') : e.target.value;
                        setCell(i, c.key, v);
                      }}
                    />
                  ) : c.choices?.(it) ? (
                    <select
                      value={String(it[c.key] ?? '')}
                      disabled={!isAdmin}
                      style={{ width: '100%' }}
                      onChange={(e) => setCell(i, c.key, e.target.value)}
                    >
                      {!c.choices(it)!.includes(String(it[c.key] ?? '')) && <option value={String(it[c.key] ?? '')}>{String(it[c.key] ?? '')}（選択肢外）</option>}
                      {c.choices(it)!.map((o) => (
                        <option key={o} value={o}>
                          {o}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input value={String(it[c.key] ?? '')} readOnly={!isAdmin} onChange={(e) => setCell(i, c.key, e.target.value)} />
                  )}
                </td>
              ))}
              {isAdmin && (
                <td className="c">
                  <button className="small danger" onClick={() => setItems((xs) => xs.filter((_, j) => j !== i))}>
                    削除
                  </button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      )}
      {isAdmin && (
        <div className="toolbar" style={{ marginTop: 12 }}>
          {!isLines && <button onClick={() => setItems((xs) => [...xs, { ...def.blank }])}>＋ 行を追加</button>}
          {isLines && (
            <select
              aria-label="別の工法の内訳を写す"
              value=""
              onChange={(e) => {
                const o = sets.find((c) => c.key === e.target.value);
                if (o) copyLines(o);
              }}
            >
              <option value="">別の工法の内訳を写す…</option>
              {sets.filter((c) => c.key !== cond.key).map((c) => (
                <option key={c.key} value={c.key}>
                  {c.method}
                </option>
              ))}
            </select>
          )}
          {type === 'condition-template' && (
            <>
              <button onClick={() => textRef.current?.click()}>テキストから読み込み</button>
              <select
                aria-label="別の工法の条件文を追加"
                value=""
                onChange={(e) => {
                  const o = COND_SETS.find((c) => c.key === e.target.value);
                  if (o) copyFromOther(o);
                }}
              >
                <option value="">別の工法の条件文を追加…</option>
                {COND_SETS.filter((c) => c.key !== cond.key).map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label}
                  </option>
                ))}
              </select>
              <input
                ref={textRef}
                type="file"
                accept=".txt,text/plain"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (f) importText(f);
                }}
              />
            </>
          )}
          {type === 'unit-price' && <button onClick={recalcEmpty}>空堀単価を「改良単価×3/4」で再計算（φ700以上）</button>}
          <span className="spacer" />
          <span>適用開始日</span>
          <input type="date" value={validFrom} onChange={(e) => setValidFrom(e.target.value)} />
          <button className="primary" onClick={save}>
            保存
          </button>
        </div>
      )}
      {!isAdmin && <p className="muted">マスタの変更は管理者のみ行えます。</p>}
    </main>
  );
}
