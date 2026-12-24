'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/client/api';
import { PASSWORD_MIN } from '@/lib/loginId';

interface U {
  id: number;
  name: string;
  email: string;
  role: 'admin' | 'editor' | 'viewer';
  disabled: boolean;
}
const ROLES = [
  ['admin', '管理者'],
  ['editor', '担当者'],
  ['viewer', '閲覧者'],
] as const;

export default function UsersPage() {
  const [users, setUsers] = useState<U[]>([]);
  const [msg, setMsg] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);
  const [form, setForm] = useState({ name: '', email: '', role: 'editor', password: '' });

  const load = useCallback(() => {
    api<{ users: U[] }>('/api/users')
      .then((r) => setUsers(r.users))
      .catch((e) => setMsg({ kind: 'error', text: (e as Error).message }));
  }, []);
  useEffect(load, [load]);

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      setMsg({ kind: 'info', text: ok });
      load();
    } catch (e) {
      setMsg({ kind: 'error', text: (e as Error).message });
    }
  };

  const update = (u: U, patch: Partial<U> & { password?: string }) =>
    run(() => api(`/api/users/${u.id}`, { method: 'PUT', json: patch }), `${u.name} を更新しました`);

  return (
    <main className="page">
      <h1>利用者管理</h1>
      {msg && <div className={`notice ${msg.kind}`}>{msg.text}</div>}
      <table className="grid" style={{ maxWidth: 1000 }}>
        <thead>
          <tr>
            <th>名前</th>
            <th>ログインID</th>
            <th>役割</th>
            <th>状態</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {users.map((u) => (
            <tr key={u.id}>
              <td>{u.name}</td>
              <td>{u.email}</td>
              <td>
                <select value={u.role} onChange={(e) => update(u, { role: e.target.value as U['role'] })}>
                  {ROLES.map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
              </td>
              <td className="c">{u.disabled ? '無効' : '有効'}</td>
              <td className="c" style={{ whiteSpace: 'nowrap' }}>
                <button className="small" onClick={() => update(u, { disabled: !u.disabled })}>
                  {u.disabled ? '有効にする' : '無効にする'}
                </button>{' '}
                <button
                  className="small"
                  onClick={() => {
                    const pw = prompt(`${u.name} の新しいパスワード（${PASSWORD_MIN}文字以上）`);
                    if (pw) update(u, { password: pw });
                  }}
                >
                  パスワード再設定
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2>利用者を追加</h2>
      <div className="form">
        <label className="req">名前</label>
        <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <label className="req">ログインID</label>
        <input type="text" placeholder="メールアドレス、または英数字と - _ .（3〜50文字）" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        <label className="req">役割</label>
        <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
          {ROLES.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
        <label className="req">初期パスワード（{PASSWORD_MIN}文字以上）</label>
        <input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
        <span />
        <div>
          <button
            className="primary"
            onClick={() =>
              run(async () => {
                await api('/api/users', { method: 'POST', json: form });
                setForm({ name: '', email: '', role: 'editor', password: '' });
              }, '利用者を追加しました')
            }
          >
            追加
          </button>
        </div>
      </div>
    </main>
  );
}
