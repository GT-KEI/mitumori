'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/lib/client/api';

interface PersonStamp {
  id: number;
  name: string;
  size: number;
  updatedAt: string;
  src: string;
}

/** マスタ管理「担当者印」タブ：担当者ごとに印影画像を登録・差し替え・削除 */
export function PersonStampMaster({ isAdmin }: { isAdmin: boolean }) {
  const [items, setItems] = useState<PersonStamp[]>([]);
  const [msg, setMsg] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [newName, setNewName] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  /** ファイル選択後に行う処理（新規登録 or 差し替え） */
  const onFile = useRef<(f: File) => void>(() => {});

  const load = useCallback(async () => {
    try {
      setItems((await api<{ items: PersonStamp[] }>('/api/person-stamps')).items);
    } catch (e) {
      setMsg({ kind: 'error', text: (e as Error).message });
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const run = async (f: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    setMsg(null);
    try {
      await f();
      setMsg({ kind: 'info', text: ok });
      await load();
      return true;
    } catch (e) {
      setMsg({ kind: 'error', text: (e as Error).message });
      return false;
    } finally {
      setBusy(false);
    }
  };

  const pick = (handler: (f: File) => void) => {
    onFile.current = handler;
    fileRef.current?.click();
  };

  const add = () => {
    const name = newName.trim();
    if (!name) {
      setMsg({ kind: 'error', text: '担当者名を入力してから画像を選んでください' });
      return;
    }
    pick(async (file) => {
      const fd = new FormData();
      fd.append('name', name);
      fd.append('file', file);
      if (await run(() => api('/api/person-stamps', { method: 'POST', body: fd }), `${name} の担当者印を登録しました`)) setNewName('');
    });
  };

  const replace = (p: PersonStamp) =>
    pick((file) => {
      const fd = new FormData();
      fd.append('file', file);
      run(() => api(`/api/person-stamps/${p.id}`, { method: 'PUT', body: fd }), `${p.name} の担当者印を差し替えました`);
    });

  const rename = (p: PersonStamp) => {
    const name = prompt('担当者名', p.name)?.trim();
    if (!name || name === p.name) return;
    const fd = new FormData();
    fd.append('name', name);
    run(() => api(`/api/person-stamps/${p.id}`, { method: 'PUT', body: fd }), `担当者名を「${name}」に変更しました`);
  };

  const remove = (p: PersonStamp) => {
    if (!confirm(`${p.name} の担当者印を削除しますか？`)) return;
    run(() => api(`/api/person-stamps/${p.id}`, { method: 'DELETE' }), `${p.name} の担当者印を削除しました`);
  };

  return (
    <>
      {msg && <div className={`notice ${msg.kind}`}>{msg.text}</div>}
      <p className="muted" style={{ fontSize: 12 }}>
        PNG（背景透過を推奨）か JPEG、1MB まで。正方形で余白の少ない画像がきれいに出ます。担当者印は、変更後すぐ反映されます（単価のような適用開始日はありません）。
      </p>
      <table className="grid" style={{ maxWidth: 800 }}>
        <thead>
          <tr>
            <th>担当者名</th>
            <th style={{ width: 120 }}>印影</th>
            <th style={{ width: 170 }}>更新日時</th>
            {isAdmin && <th style={{ width: 230 }}></th>}
          </tr>
        </thead>
        <tbody>
          {items.map((p) => (
            <tr key={p.id}>
              <td>{p.name}</td>
              <td className="c">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.src} alt={`${p.name} の担当者印`} style={{ width: 80, height: 80, objectFit: 'contain' }} />
              </td>
              <td className="c">{new Date(p.updatedAt).toLocaleString('ja-JP')}</td>
              {isAdmin && (
                <td className="c">
                  <button className="small" disabled={busy} onClick={() => replace(p)}>
                    差し替え
                  </button>{' '}
                  <button className="small" disabled={busy} onClick={() => rename(p)}>
                    名前変更
                  </button>{' '}
                  <button className="small danger" disabled={busy} onClick={() => remove(p)}>
                    削除
                  </button>
                </td>
              )}
            </tr>
          ))}
          {!items.length && (
            <tr>
              <td colSpan={isAdmin ? 4 : 3} className="c muted">
                登録された担当者印はありません
              </td>
            </tr>
          )}
        </tbody>
      </table>
      {isAdmin && (
        <div className="toolbar" style={{ marginTop: 12 }}>
          <input placeholder="担当者名" value={newName} maxLength={50} onChange={(e) => setNewName(e.target.value)} style={{ width: 200 }} />
          <button className="primary" disabled={busy} onClick={add}>
            ＋ 画像を選んで登録
          </button>
        </div>
      )}
      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) onFile.current(f);
        }}
      />
    </>
  );
}
