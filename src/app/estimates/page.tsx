'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/client/api';
import { OPTIONS } from '@/lib/calc/defaults';
import { yen } from '@/lib/format';
import type { EstimateFormat } from '@/lib/calc/types';
import { NewEstimateDialog } from '@/components/NewEstimateDialog';

interface Row {
  id: number;
  estimateNo: string;
  format: EstimateFormat;
  projectName: string;
  method1Name: string;
  methodName: string;
  customerName: string;
  submitDate: string;
  submitTotal: number;
  status: string;
  updatedBy: string;
  updatedAt: string;
}

/** 一覧の工法は「工法説明1/工法説明2」。幅が足りなければ / の後で折り返す（括弧内の性能証明番号は省く。全文はマウスを重ねると表示） */
const shortMethod = (s: string) => s.replace(/[(（].*$/, '');

export default function EstimateListPage() {
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>([]);
  const [role, setRole] = useState<string>('viewer');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const canEdit = role === 'admin' || role === 'editor';

  const load = useCallback(async () => {
    const sp = new URLSearchParams({ q, status, from, to });
    try {
      const r = await api<{ rows: Row[]; role: string }>(`/api/estimates?${sp}`);
      setRows(r.rows);
      setRole(r.role);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [q, status, from, to]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const [choosing, setChoosing] = useState(false);
  const create = (format: EstimateFormat) =>
    run(async () => {
      setChoosing(false);
      const r = await api<{ id: number }>(`/api/estimates?format=${format}`, { method: 'POST' });
      router.push(`/estimates/${r.id}`);
    });
  const copy = (id: number) =>
    run(async () => {
      const r = await api<{ id: number }>(`/api/estimates/${id}/copy`, { method: 'POST' });
      router.push(`/estimates/${r.id}`);
    });
  const remove = (row: Row) =>
    run(async () => {
      if (!confirm(`${row.estimateNo}「${row.projectName}」を削除しますか？`)) return;
      await api(`/api/estimates/${row.id}`, { method: 'DELETE' });
      await load();
    });
  const importExcel = (file: File) =>
    run(async () => {
      const fd = new FormData();
      fd.append('file', file);
      const r = await api<{ id: number }>('/api/import/excel', { method: 'POST', body: fd });
      router.push(`/estimates/${r.id}`);
    });

  return (
    <main className="page">
      <h1>見積一覧</h1>
      <div className="toolbar">
        <input placeholder="工事名・客先名・見積番号・工法" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 260 }} />
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">状態：すべて</option>
          {OPTIONS.status.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <span>提出日</span>
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />〜
        <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        <span className="spacer" />
        {canEdit && (
          <>
            <button onClick={() => fileRef.current?.click()} disabled={busy}>
              Excel取込
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f) importExcel(f);
              }}
            />
            <button className="primary" onClick={() => setChoosing(true)} disabled={busy}>
              新規作成
            </button>
          </>
        )}
      </div>
      {choosing && <NewEstimateDialog onCreate={create} onClose={() => setChoosing(false)} />}
      {error && <div className="notice error">{error}</div>}
      <table className="grid">
        <thead>
          <tr>
            <th>見積番号</th>
            <th>工事名</th>
            <th>工法</th>
            <th>客先</th>
            <th>提出日</th>
            <th>上代価格</th>
            <th>状態</th>
            <th>更新者</th>
            <th>更新日時</th>
            {canEdit && <th></th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="clickable" onClick={() => router.push(`/estimates/${r.id}`)}>
              <td className="nobreak">{r.estimateNo}</td>
              <td>{r.projectName}</td>
              <td style={{ minWidth: 270 }} title={[r.method1Name, r.methodName].filter(Boolean).join('/')}>
                {r.method1Name && <span className="chunk">{r.method1Name}{r.methodName && '/'}</span>}
                <span className="chunk">{shortMethod(r.methodName)}</span> {r.format === 'manual' && <span className="status">手入力</span>}
              </td>
              <td>{r.customerName}</td>
              <td className="c nobreak">{r.submitDate}</td>
              <td className="r">{yen(r.submitTotal)}</td>
              <td className="c">
                <span className={`status nobreak s-${r.status}`}>{r.status}</span>
              </td>
              <td>{r.updatedBy}</td>
              <td className="c">{new Date(r.updatedAt).toLocaleString('ja-JP')}</td>
              {canEdit && (
                <td className="c" onClick={(e) => e.stopPropagation()} style={{ whiteSpace: 'nowrap' }}>
                  <button className="small" onClick={() => copy(r.id)} disabled={busy}>
                    複製
                  </button>{' '}
                  <button className="small danger" onClick={() => remove(r)} disabled={busy}>
                    削除
                  </button>
                </td>
              )}
            </tr>
          ))}
          {!rows.length && (
            <tr>
              <td colSpan={10} className="c muted">
                見積がありません
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </main>
  );
}
