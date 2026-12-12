'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/lib/client/api';

interface Stamp {
  code: string;
  size: number;
  updatedAt: string;
  src: string;
}

/** 鑑に社印を押す会社（A・C＝グランドテック、D＝遠藤ソイル） */
const ISSUERS = [
  { code: 'GT', use: '鑑 A・C（原価・社内確認用）' },
  { code: 'ENDO', use: '鑑 D（提出用）' },
];

/** マスタ管理「社印」タブ：会社ごとに印影画像を登録・差し替え・削除 */
export function StampMaster({ isAdmin }: { isAdmin: boolean }) {
  const [stamps, setStamps] = useState<Stamp[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const target = useRef('');

  const load = useCallback(async () => {
    try {
      const [s, c] = await Promise.all([
        api<{ items: Stamp[] }>('/api/stamps'),
        api<{ items: { code: string; name: string }[] }>('/api/masters/company'),
      ]);
      setStamps(s.items);
      setNames(Object.fromEntries(c.items.map((x) => [x.code, x.name])));
    } catch (e) {
      setMsg({ kind: 'error', text: (e as Error).message });
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const run = async (f: () => Promise<void>, ok: string) => {
    setBusy(true);
    setMsg(null);
    try {
      await f();
      setMsg({ kind: 'info', text: ok });
      await load();
    } catch (e) {
      setMsg({ kind: 'error', text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const upload = (code: string, file: File) =>
    run(async () => {
      const fd = new FormData();
      fd.append('file', file);
      await api(`/api/stamps/${code}`, { method: 'PUT', body: fd });
    }, `${names[code] || code} の社印を登録しました`);

  const remove = (code: string) => {
    if (!confirm(`${names[code] || code} の社印を削除しますか？\n削除後は、社名から作る角印が押されます。`)) return;
    run(() => api(`/api/stamps/${code}`, { method: 'DELETE' }).then(() => undefined), `${names[code] || code} の社印を削除しました`);
  };

  const pick = (code: string) => {
    target.current = code;
    fileRef.current?.click();
  };

  // 鑑に使う会社に加え、それ以外のコードで登録済みのものも表示する
  const codes = [...ISSUERS.map((x) => x.code), ...stamps.map((s) => s.code).filter((c) => !ISSUERS.some((x) => x.code === c))];

  return (
    <>
      {msg && <div className={`notice ${msg.kind}`}>{msg.text}</div>}
      <p className="muted" style={{ fontSize: 12 }}>
        PNG（背景透過を推奨）か JPEG、1MB まで。正方形で余白の少ない画像がきれいに出ます。登録が無い会社は、社名から「◯◯之印」の角印を自動で作って押します。
        社印はすべての見積の帳票に、変更後すぐ反映されます（単価のような適用開始日はありません）。
      </p>
      <table className="grid" style={{ maxWidth: 900 }}>
        <thead>
          <tr>
            <th style={{ width: 90 }}>コード</th>
            <th>会社名</th>
            <th>押す帳票</th>
            <th style={{ width: 120 }}>印影</th>
            <th style={{ width: 170 }}>更新日時</th>
            {isAdmin && <th style={{ width: 170 }}></th>}
          </tr>
        </thead>
        <tbody>
          {codes.map((code) => {
            const s = stamps.find((x) => x.code === code);
            return (
              <tr key={code}>
                <td>{code}</td>
                <td>{names[code] ?? ''}</td>
                <td>{ISSUERS.find((x) => x.code === code)?.use ?? '—'}</td>
                <td className="c">
                  {s ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={s.src} alt={`${code} の社印`} style={{ width: 80, height: 80, objectFit: 'contain' }} />
                  ) : (
                    <span className="muted">未登録（自動の角印）</span>
                  )}
                </td>
                <td className="c">{s ? new Date(s.updatedAt).toLocaleString('ja-JP') : ''}</td>
                {isAdmin && (
                  <td className="c">
                    <button className="small" disabled={busy} onClick={() => pick(code)}>
                      {s ? '差し替え' : '登録'}
                    </button>{' '}
                    {s && (
                      <button className="small danger" disabled={busy} onClick={() => remove(code)}>
                        削除
                      </button>
                    )}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) upload(target.current, f);
        }}
      />
    </>
  );
}
