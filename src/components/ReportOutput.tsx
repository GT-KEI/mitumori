'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useMe } from '@/lib/client/useMe';
import { api } from '@/lib/client/api';
import { personCaption } from '@/lib/calc/defaults';
import type { EstimateFormat } from '@/lib/calc/types';
import type { EstimateDto } from '@/lib/estimate/view';
import { ISSUERS, REPORT_NAMES, VIEWER_KINDS, kindsOf, setsOf, type ReportKind } from '@/lib/report/templates';

const MODES = {
  pdf: { title: 'PDF出力', api: 'pdf', ext: 'pdf', button: 'PDFダウンロード', fail: 'PDFを作成できませんでした' },
  excel: { title: 'EXCEL出力', api: 'excel', ext: 'xlsx', button: 'EXCELダウンロード', fail: 'EXCELを作成できませんでした' },
} as const;

/** PDF出力・EXCEL出力の共通画面（帳票の選択・押印・NET記載・プレビュー・ダウンロード） */
export function ReportOutput({ id, mode }: { id: string; mode: keyof typeof MODES }) {
  const M = MODES[mode];
  const params = { id };
  const me = useMe();
  const internal = me?.role === 'admin' || me?.role === 'editor';
  // 見積の形式（GT⇔ES見積形式／手入力用）で出せる帳票が違う
  const [format, setFormat] = useState<EstimateFormat | null>(null);
  const manual = format === 'manual';
  const allowed = kindsOf(format ?? undefined).filter((k) => internal || VIEWER_KINDS.includes(k));
  const sets = setsOf(format ?? undefined).filter((s) => s.kinds.every((k) => allowed.includes(k)));
  // 既定は先頭のセット（グランドテックNET提出）。閲覧者は出力できる最初のセット
  const [kinds, setKinds] = useState<ReportKind[]>([]);
  useEffect(() => {
    api<EstimateDto>(`/api/estimates/${id}`)
      .then((d) => setFormat(d.input.format ?? 'standard'))
      .catch((e) => setError((e as Error).message));
  }, [id]);
  useEffect(() => {
    if (me && format) setKinds(sets[0]?.kinds ?? allowed);
  }, [me?.role, format]);
  const [previewUrl, setPreviewUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const [stamp, setStamp] = useState(true); // 社印
  const [pstamp, setPstamp] = useState(true); // 現場担当印
  const [sstamp, setSstamp] = useState(true); // 営業担当印
  const [issuer, setIssuer] = useState<string>(ISSUERS[0].id); // 手入力用の表紙の自社名
  const [gtNet, setGtNet] = useState(false); // 原価は既定で載せない
  const [endoNet, setEndoNet] = useState(true);
  const [genka, setGenka] = useState(false); // 手入力用の原価計も既定で載せない

  useEffect(() => setPreviewUrl(''), [kinds, stamp, pstamp, sstamp, gtNet, endoNet, genka, issuer]);

  const toggle = (k: ReportKind) => setKinds((ks) => (ks.includes(k) ? ks.filter((x) => x !== k) : [...ks, k]));
  const q = `${encodeURIComponent(kinds.join(','))}&stamp=${stamp ? 1 : 0}&pstamp=${pstamp ? 1 : 0}&sstamp=${sstamp ? 1 : 0}&gtnet=${gtNet ? 1 : 0}&endonet=${endoNet ? 1 : 0}&genka=${manual && genka ? 1 : 0}${manual ? `&issuer=${issuer}` : ''}`;

  const download = async () => {
    setBusy(true);
    setError('');
    try {
      const res = await fetch(`/api/estimates/${params.id}/${M.api}?kinds=${q}`, { method: 'POST' });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `${M.fail}（${res.status}）`);
      }
      const cd = res.headers.get('Content-Disposition') ?? '';
      const m = /filename\*=UTF-8''([^;]+)/.exec(cd);
      const name = m ? decodeURIComponent(m[1]) : `estimate.${M.ext}`;
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="page">
      <div className="toolbar">
        <h1 style={{ margin: 0 }}>{M.title}</h1>
        <span className="spacer" />
        <Link className="btn" href={`/estimates/${params.id}`}>
          編集画面へ戻る
        </Link>
      </div>
      <div className="card">
        <div className="toolbar">
          <strong>帳票セット：</strong>
          {sets.map((s) => (
            <button key={s.id} onClick={() => setKinds(s.kinds)} className={s.kinds.join() === kinds.join() ? 'primary' : ''}>
              {s.name}（{s.kinds.join('＋')}）
            </button>
          ))}
        </div>
        <div className="toolbar">
          {allowed.map((k) => (
            <label key={k} style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
              <input type="checkbox" checked={kinds.includes(k)} onChange={() => toggle(k)} />
              {k}：{REPORT_NAMES[k]}
            </label>
          ))}
        </div>
        {manual && (
          <div className="toolbar" role="radiogroup" aria-label="表紙社名">
            <span>表紙社名：</span>
            {ISSUERS.map((x) => (
              <label key={x.id} style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
                <input type="radio" name="issuer" checked={issuer === x.id} onChange={() => setIssuer(x.id)} />
                {x.name}
              </label>
            ))}
          </div>
        )}
        <div className="toolbar">
          <label style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
            <input
              type="checkbox"
              checked={stamp}
              onChange={(e) => {
                setStamp(e.target.checked);
                if (!manual) {
                  // GT⇔ES見積形式は社印と担当者印をまとめて切り替える
                  setPstamp(e.target.checked);
                  setSstamp(e.target.checked);
                }
              }}
            />
            {manual ? '社印を押印' : '表紙（A・C・D）に押印'}
          </label>
          {manual && (
            <>
              <label style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
                <input type="checkbox" checked={sstamp} onChange={(e) => setSstamp(e.target.checked)} />
                {personCaption('manual', 'submit')}印を押印
              </label>
              <label style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
                <input type="checkbox" checked={pstamp} onChange={(e) => setPstamp(e.target.checked)} />
                {personCaption('manual', 'cost')}印を押印
              </label>
            </>
          )}
          {manual && internal && (
            <label style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
              <input type="checkbox" checked={genka} onChange={(e) => setGenka(e.target.checked)} />
              当社NET(税抜) を記載（I）
            </label>
          )}
          {!manual && (
            <>
              <label style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
                <input type="checkbox" checked={gtNet} onChange={(e) => setGtNet(e.target.checked)} />
                原価(税抜) : グランドテックNETを記載 (C・D)
              </label>
              <label style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
                <input type="checkbox" checked={endoNet} onChange={(e) => setEndoNet(e.target.checked)} />
                NET(税抜) : 遠藤ソイルNET を記載（C・D）
              </label>
            </>
          )}
        </div>
        <p className="muted" style={{ fontSize: 12, margin: '0 0 8px' }}>
          帳票は最後に保存した版の内容で作成されます。{mode === 'excel' && 'EXCELは帳票ごとに1シートで、値と書式だけが入ります（計算式は入りません。社印は登録した画像があるときだけ入ります）。'}{!manual && '客先に渡すときは、NET を記載しない設定にしてください（記載すると C・D にその NET が載ります）。'}{manual && internal && '客先に渡すときは「当社NET(税抜) を記載」のチェックを外してください。'}
        </p>
        <div className="toolbar" style={{ marginBottom: 0 }}>
          <button disabled={!kinds.length} onClick={() => setPreviewUrl(`/api/estimates/${params.id}/report?kinds=${q}&t=${Date.now()}`)}>
            プレビュー
          </button>
          <button className="primary" disabled={!kinds.length || busy} onClick={download}>
            {busy ? '作成中…' : M.button}
          </button>
        </div>
      </div>
      {error && <div className="notice error">{error}</div>}
      {previewUrl && <iframe className="preview" src={previewUrl} title="プレビュー" />}
    </main>
  );
}
