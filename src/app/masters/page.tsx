'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '@/lib/client/api';
import { useMe } from '@/lib/client/useMe';
import { todayIso } from '@/lib/format';
import { NumInput } from '@/components/fields';
import { FORMAT_NAMES, METHOD0_NAMES } from '@/lib/calc/defaults';
import { blankManualLines, calcManual } from '@/lib/calc/manual';
import type { EstimateFormat, ManualLineInput } from '@/lib/calc/types';
import { ManualLinesTable } from '@/components/ManualLinesTable';
import { MethodMaster, type Methods } from '@/components/MethodMaster';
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
};

const DEFS: { type: string; name: string; cols: Col[]; blank: Item }[] = [
  {
    type: 'company',
    name: '会社情報',
    cols: [
      { key: 'code', label: 'コード', kind: 'text', width: 130 },
      { key: 'name', label: '名称', kind: 'text' },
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
  // 内訳明細書は見積の「③ 見積内訳」と同じ表で入力する（cols は使わない）
  { type: 'manual-line', name: '内訳明細書', cols: [], blank: {} },
];

/**
 * 見積条件文・内訳明細書の区分（METHOD_0 × METHOD_1 × METHOD_2）。内訳明細書は手入力の区分だけ使う。
 * 工法は工法表記マスタに登録したもの（GT⇔ES見積形式は METHOD_1 が固定なので空）
 */
type CondSet = { key: string; format: EstimateFormat; method1: string; method: string; label: string };
const standardSets = (methods: Methods | null): CondSet[] =>
  (methods?.standard ?? []).map((m) => ({ key: `standard:${m}`, format: 'standard', method1: '', method: m, label: m }));
const manualSets = (methods: Methods | null): CondSet[] =>
  (methods?.manual ?? []).flatMap((g) =>
    g.methods.map((m) => ({ key: `manual:${g.name}\n${m}`, format: 'manual' as const, method1: g.name, method: m, label: `${METHOD0_NAMES.manual}：${g.name}／${m}` })),
  );
const queryOf = (c: CondSet) => `&format=${c.format}&method1=${encodeURIComponent(c.method1)}&method=${encodeURIComponent(c.method)}`;

/** マスタを使う見積の形式ごとのタブ。見積条件文は形式ごとに別の内容なので両方に出す */
type GroupId = 'common' | EstimateFormat;
const GROUPS: { id: GroupId; name: string; types: string[] }[] = [
  { id: 'common', name: '共通', types: ['company', 'stamp', 'person_stamp', 'method'] },
  { id: 'standard', name: FORMAT_NAMES.standard, types: ['unit-price', 'machine', 'backhoe', 'test-price', 'condition-template'] },
  { id: 'manual', name: FORMAT_NAMES.manual, types: ['manual-line', 'condition-template'] },
];
const tabName = (type: string) =>
  type === 'method' ? '工法表記' : type === 'stamp' ? '社印' : type === 'person_stamp' ? '担当者印' : DEFS.find((d) => d.type === type)!.name;

export default function MastersPage() {
  const me = useMe();
  const isAdmin = me?.role === 'admin';
  const [{ group, type }, setTab] = useState<{ group: GroupId; type: string }>({ group: 'common', type: 'company' });
  /** 工法表記・社印・担当者印タブは単価系と作りが違う（適用開始日なし）ので別コンポーネント */
  const isSeparate = type === 'method' || type === 'stamp' || type === 'person_stamp';
  const def = DEFS.find((d) => d.type === type) ?? DEFS[0];
  /** 見積条件文は METHOD_0（見積の形式）と工法ごとに、内訳明細書は手入力の工法ごとに別々に登録する */
  const isLines = type === 'manual-line';
  const isCondition = type === 'condition-template';
  const hasSets = isCondition || isLines;
  const [methods, setMethods] = useState<Methods | null>(null);
  const manual = manualSets(methods);
  const standard = standardSets(methods);
  const allSets = [...standard, ...manual];
  const sets = group === 'manual' ? manual : standard; // METHOD_0 はタブの分類で決まる
  /** 形式ごとに、選んでいる区分（無い・消えたときは先頭） */
  const [selected, setSelected] = useState<Partial<Record<GroupId, string>>>({});
  const cond: CondSet | undefined = sets.find((c) => c.key === selected[group]) ?? sets[0];
  const select = (c: CondSet | undefined) => c && setSelected((s) => ({ ...s, [group]: c.key }));
  const condQuery = hasSets && cond ? queryOf(cond) : '';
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
    if (isSeparate || (hasSets && !condQuery)) return; // 工法の一覧を読み込むまで待つ
    try {
      const r = await api<{ validFrom: string | null; items: Item[]; revisions: string[] }>(`/api/masters/${type}?date=${viewDate}${condQuery}`);
      if (seq !== loadSeq.current) return; // 読み込み中に別のタブ・区分へ移った
      setItems(type === 'manual-line' && !r.items.length ? (blankManualLines() as unknown as Item[]) : r.items);
      setCurrent(r.validFrom);
      setRevisions(r.revisions);
    } catch (e) {
      setMsg({ kind: 'error', text: (e as Error).message });
    }
  }, [type, viewDate, condQuery, isSeparate, hasSets]);
  useEffect(() => {
    load();
  }, [load]);

  // 工法の一覧。工法表記と、工法ごとに登録するタブを開くたびに最新にする
  const needsMethods = type === 'method' || hasSets;
  useEffect(() => {
    if (needsMethods)
      api<Methods>('/api/methods')
        .then(setMethods)
        .catch((e) => setMsg({ kind: 'error', text: (e as Error).message }));
  }, [needsMethods, type, group]);

  const setCell = (i: number, k: string, v: string | number) =>
    setItems((xs) => xs.map((x, j) => (j === i ? { ...x, [k]: v } : x)));

  const save = async () => {
    if (!confirm(`${validFrom} 適用の「${def.name}${hasSets ? `（${cond?.label}）` : ''}」として保存しますか？\n同じ適用開始日の登録があれば置き換えます。保存済みの見積の金額は変わりません。`)) return;
    try {
      await api(`/api/masters/${type}`, { method: 'PUT', json: { validFrom, items, ...(hasSets && cond ? { format: cond.format, method1: cond.method1, method: cond.method } : {}) } });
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
        setMsg({ kind: 'error', text: `「${other.label}」の内訳明細書は未登録です` });
        return;
      }
      if (!confirm(`今の表示を「${other.label}」の内訳（${r.items.length}行）に置き換えますか？`)) return;
      setItems(r.items.map(({ methodName: _m, method1Name: _m1, sortNo: _s, ...x }) => x));
      setMsg({ kind: 'info', text: `「${other.label}」の${r.items.length}行を写しました。「保存」を押すと登録されます。` });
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

  if (isSeparate) {
    return (
      <main className="page">
        <h1>マスタ管理</h1>
        {tabs}
        {type === 'method' && methods && <MethodMaster isAdmin={isAdmin} data={methods} onSaved={setMethods} />}
        {type === 'stamp' && <StampMaster isAdmin={isAdmin} />}
        {type === 'person_stamp' && <PersonStampMaster isAdmin={isAdmin} />}
      </main>
    );
  }

  return (
    <main className="page">
      <h1>マスタ管理</h1>
      {tabs}
      {hasSets && cond && (
        <div className="toolbar">
          <label htmlFor="cond-method1">選択1</label>
          {group === 'manual' ? (
            <select id="cond-method1" value={cond.method1} onChange={(e) => select(sets.find((c) => c.method1 === e.target.value))}>
              {methods?.manual.map((g) => (
                <option key={g.name}>{g.name}</option>
              ))}
            </select>
          ) : (
            <strong id="cond-method1">{METHOD0_NAMES.standard}</strong>
          )}
          <label htmlFor="cond-method">選択2</label>
          <select id="cond-method" value={cond.key} onChange={(e) => select(sets.find((c) => c.key === e.target.value))}>
            {sets.filter((c) => c.method1 === cond.method1).map((c) => (
              <option key={c.key} value={c.key}>
                {c.method}
              </option>
            ))}
          </select>
          <span className="muted">{isLines ? '内訳は 選択1・選択2 ごとに別々に保存し、手入力用の新規作成時に初期表示します。' : '条件文は 選択1・選択2 ごとに別々に保存します。'}</span>
        </div>
      )}
      <div className="toolbar">
        <span>表示する日付</span>
        <input type="date" value={viewDate} onChange={(e) => setViewDate(e.target.value)} />
        <span className="muted">適用中：{current ?? '未登録'}</span>
        <span className="muted">登録済みの適用開始日：{revisions.join('、') || 'なし'}</span>
      </div>
      {type === 'condition-template' && group === 'manual' && !current && (
        <p className="muted" style={{ fontSize: 12 }}>
          この工法の条件文は未登録です。登録するまで、手入力用の見積には GT⇔ES見積形式の同じ工法の条件文を初期表示します（同じ工法が無いときは空欄）。
        </p>
      )}
      {msg && <div className={`notice ${msg.kind}`}>{msg.text}</div>}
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
              {sets.filter((c) => c.key !== cond?.key).map((c) => (
                <option key={c.key} value={c.key}>
                  {c.method1}／{c.method}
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
                  const o = allSets.find((c) => c.key === e.target.value);
                  if (o) copyFromOther(o);
                }}
              >
                <option value="">別の工法の条件文を追加…</option>
                {allSets.filter((c) => c.key !== cond?.key).map((c) => (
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
          <button className="primary" onClick={save} disabled={hasSets && !cond}>
            保存
          </button>
        </div>
      )}
      {!isAdmin && <p className="muted">マスタの変更は管理者のみ行えます。</p>}
    </main>
  );
}
