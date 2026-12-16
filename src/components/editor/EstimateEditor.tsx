'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { calculate } from '@/lib/calc';
import type { EstimateInput, MasterSnapshot } from '@/lib/calc/types';
import { validateInput, type FieldErrors } from '@/lib/estimate/validate';
import { isFullResult, type EstimateDto } from '@/lib/estimate/view';
import { pct, yen } from '@/lib/format';
import { ApiError, api } from '@/lib/client/api';
import { BasicTab } from './BasicTab';
import { QuantityTab } from './QuantityTab';
import { CostSheetTab } from './CostSheetTab';
import { CostTab } from './CostTab';
import { RateTab } from './RateTab';
import { ConditionsTab } from './ConditionsTab';
import { ManualTab } from './ManualTab';
import type { TabProps } from './types';

const TABS = [
  { id: 'basic', name: '① 基本情報', internal: false, C: BasicTab },
  { id: 'quantity', name: '② 数量算定', internal: false, C: QuantityTab },
  { id: 'costSheet', name: '③ 原価計算', internal: true, C: CostSheetTab },
  { id: 'cost', name: '④ 見積内訳（グランドテック）', internal: true, C: CostTab },
  { id: 'rate', name: '⑤ 見積内訳（客先用）', internal: true, C: RateTab },
  { id: 'conditions', name: '⑥ 見積条件', internal: false, C: ConditionsTab },
] as const;
/** 手入力用の見積のタブ */
const MANUAL_TABS = [
  { id: 'basic', name: '① 基本情報', internal: false, C: BasicTab },
  { id: 'quantity', name: '② 数量算定', internal: false, C: QuantityTab },
  { id: 'manual', name: '③ 見積内訳', internal: false, C: ManualTab },
  { id: 'costSheet', name: '④ 原価計算', internal: true, C: CostSheetTab },
  { id: 'conditions', name: '⑤ 見積条件', internal: false, C: ConditionsTab },
] as const;
type TabId = (typeof TABS)[number]['id'] | (typeof MANUAL_TABS)[number]['id'];

const AUTOSAVE_MS = 30_000;

interface Props {
  dto: Pick<EstimateDto, 'internal' | 'input' | 'master' | 'result'> & Partial<EstimateDto>;
  /** 過去版の閲覧など、保存しない表示 */
  viewOnly?: boolean;
  title: string;
  onReload?: () => void;
}

export function EstimateEditor({ dto, viewOnly, title, onReload }: Props) {
  const readOnly = viewOnly || !dto.internal;
  const [input, setInput] = useState<EstimateInput>(dto.input);
  const [master] = useState<MasterSnapshot | null>(dto.master);
  const [version, setVersion] = useState(dto.version ?? 0);
  const [tab, setTab] = useState<TabId>('basic');
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ kind: 'info' | 'error' | 'warn'; text: string } | null>(null);
  const [serverErrors, setServerErrors] = useState<FieldErrors>({});
  const [conflict, setConflict] = useState(false);
  const [draftNotice, setDraftNotice] = useState(
    !!dto.draft && !!dto.updatedAt && new Date(dto.draft.savedAt) > new Date(dto.updatedAt),
  );
  const draftDirty = useRef(false);

  const set = useCallback((fn: (d: EstimateInput) => void) => {
    setInput((prev) => {
      const next = structuredClone(prev);
      fn(next);
      return next;
    });
    setDirty(true);
    draftDirty.current = true;
  }, []);

  // 入力のたびにブラウザ内で即時再計算（サーバーと同じ計算モジュール）
  const result = useMemo(() => (master && dto.internal ? calculate(input, master) : dto.result), [input, master, dto.internal, dto.result]);
  const errors = useMemo<FieldErrors>(
    () => (readOnly || !master ? {} : { ...validateInput(input, master), ...serverErrors }),
    [input, master, readOnly, serverErrors],
  );

  const save = useCallback(
    async (refreshMaster = false) => {
      if (readOnly || saving || !dto.id) return;
      setSaving(true);
      setMessage(null);
      try {
        const r = await api<{ version: number }>(`/api/estimates/${dto.id}`, {
          method: 'PUT',
          json: { input, version, refreshMaster },
        });
        setVersion(r.version);
        setDirty(false);
        draftDirty.current = false;
        setServerErrors({});
        setDraftNotice(false);
        setMessage({ kind: 'info', text: `保存しました（第${r.version}版）` });
        if (refreshMaster) onReload?.();
      } catch (e) {
        if (e instanceof ApiError && e.status === 409) {
          setConflict(true);
          setMessage({ kind: 'error', text: `${e.message}（入力中の内容は画面に残っています）` });
        } else if (e instanceof ApiError && e.body.fieldErrors) {
          setServerErrors(e.body.fieldErrors as FieldErrors);
          setMessage({ kind: 'error', text: '入力内容に誤りがあります。赤枠の欄を確認してください' });
        } else {
          setMessage({ kind: 'error', text: (e as Error).message });
        }
      } finally {
        setSaving(false);
      }
    },
    [readOnly, saving, dto.id, input, version, onReload],
  );

  // Ctrl+S で保存
  useEffect(() => {
    if (readOnly) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        save();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [save, readOnly]);

  // 30秒ごとに下書きを自動保存（版は増やさない）
  const inputRef = useRef(input);
  inputRef.current = input;
  useEffect(() => {
    if (readOnly || !dto.id) return;
    const t = setInterval(() => {
      if (!draftDirty.current) return;
      draftDirty.current = false;
      api(`/api/estimates/${dto.id}/draft`, { method: 'PUT', json: { input: inputRef.current } }).catch(() => {
        draftDirty.current = true;
      });
    }, AUTOSAVE_MS);
    return () => clearInterval(t);
  }, [readOnly, dto.id]);

  // 未保存のまま離れるときに確認
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  const manual = input.format === 'manual' ? result.manual : undefined;
  const tabs = (input.format === 'manual' ? MANUAL_TABS : TABS).filter((t) => dto.internal || !t.internal);
  const Current = (tabs.find((t) => t.id === tab) ?? tabs[0]).C as (p: TabProps) => JSX.Element | null;
  const errorCount = Object.keys(errors).length;
  const full = isFullResult(result) ? result : null;
  const std = manual ? null : full; // GT⇔ES見積形式の集計

  return (
    <main className="page">
      <div className="toolbar">
        <h1 style={{ margin: 0 }}>{title}</h1>
        {!!version && <span className="muted">第{version}版</span>}
        {dirty && <span className="status">未保存</span>}
        <span className="spacer" />
        {dto.id && !viewOnly && (
          <>
            <Link className="btn" href={`/estimates/${dto.id}/versions`}>
              版履歴
            </Link>
            <Link className="btn" href={`/estimates/${dto.id}/pdf`}>
              PDF出力
            </Link>
            <Link className="btn" href={`/estimates/${dto.id}/excel`}>
              EXCEL出力
            </Link>
          </>
        )}
        {!readOnly && (
          <button className="primary" onClick={() => save()} disabled={saving || conflict}>
            {saving ? '保存中…' : '保存 (Ctrl+S)'}
          </button>
        )}
      </div>

      {draftNotice && dto.draft && !readOnly && (
        <div className="notice warn">
          保存されていない下書きがあります（{new Date(dto.draft.savedAt).toLocaleString('ja-JP')}）。{' '}
          <button
            className="small"
            onClick={() => {
              setInput(dto.draft!.input);
              setDirty(true);
              setDraftNotice(false);
            }}
          >
            下書きを復元
          </button>{' '}
          <button className="small" onClick={() => setDraftNotice(false)}>
            無視する
          </button>
        </div>
      )}
      {message && (
        <div className={`notice ${message.kind}`}>
          {message.text}{' '}
          {conflict && onReload && (
            <button
              className="small"
              onClick={() => {
                if (confirm('入力中の内容を破棄して最新の内容を読み込みますか？')) onReload();
              }}
            >
              最新の内容を読み込む
            </button>
          )}
        </div>
      )}

      <div className="editor">
        <div>
          <div className="tabs">
            {tabs.map((t) => (
              <button key={t.id} className={t.id === tab ? 'active' : ''} onClick={() => setTab(t.id)}>
                {t.name}
              </button>
            ))}
          </div>
          <Current input={input} set={set} result={result} master={master} readOnly={readOnly} errors={errors} />
        </div>

        <aside className="sidebar">
          <dl>
            {manual && (
              <>
                <dt>内訳合計</dt>
                <dd>{yen(manual.detailTotal)} 円</dd>
                <dt>値引き</dt>
                <dd>{yen(manual.discount)} 円</dd>
              </>
            )}
            {std && (
              <>
                <dt>施工日数</dt>
                <dd className="big">{std.cost.workDays} 日</dd>
                <dt>グランドテックNET</dt>
                <dd className="big">{yen(std.cost.total)} 円</dd>
                <dt>端数調整</dt>
                <dd style={{ color: std.cost.adjustment > 0 ? 'var(--danger)' : undefined }}>{yen(std.cost.adjustment)} 円</dd>
                <dt>遠藤ソイルNET</dt>
                <dd className="big">{yen(std.profit.endoNet)} 円</dd>
              </>
            )}
            <dt>{manual ? '御見積金額' : '上代価格'}</dt>
            <dd className="big">{yen(result.submit.total)} 円</dd>
            {std && (
              <>
                <dt>遠藤ソイル利益</dt>
                <dd>
                  {yen(std.profit.profit)} 円
                  <div className="muted" style={{ fontWeight: 'normal' }}>
                    {pct(std.profit.profitRate)}
                  </div>
                </dd>
                <dt>取決予想利益</dt>
                <dd>
                  {yen(std.profit.finalProfit)} 円
                  <div className="muted" style={{ fontWeight: 'normal' }}>
                    {pct(std.profit.finalProfitRate)}
                  </div>
                </dd>
              </>
            )}
          </dl>
          {full && full.warnings.length > 0 && (
            <div className="notice warn" style={{ marginTop: 12, fontSize: 12 }}>
              {full.warnings.map((w) => (
                <div key={w}>⚠ {w}</div>
              ))}
            </div>
          )}
          {!readOnly && errorCount > 0 && (
            <div className="notice error" style={{ marginTop: 12, fontSize: 12 }}>
              入力エラー {errorCount} 件（保存できません）
            </div>
          )}
          {!readOnly && dto.id && (
            <button
              style={{ marginTop: 12, width: '100%' }}
              disabled={saving || conflict}
              onClick={() => {
                const msg = manual
                  ? '現在のマスタの会社情報と、見積条件・内訳明細書の初期内容を取り直して保存しますか？（入力済みの内訳と見積条件は変わりません。見積条件が空のときは初期文を入れます）'
                  : '現在のマスタ単価を取り直して保存しますか？（金額が変わる場合があります）';
                if (confirm(msg)) save(true);
              }}
            >
              {manual ? '最新のマスタで保存' : '最新の単価で保存'}
            </button>
          )}
          {dto.updatedByName && (
            <p className="muted" style={{ fontSize: 12, marginBottom: 0 }}>
              最終更新：{dto.updatedByName}
              <br />
              {dto.updatedAt && new Date(dto.updatedAt).toLocaleString('ja-JP')}
            </p>
          )}
        </aside>
      </div>
    </main>
  );
}
