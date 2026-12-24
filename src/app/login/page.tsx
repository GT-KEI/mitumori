'use client';
import { useState, type FormEvent } from 'react';
import { api } from '@/lib/client/api';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api('/api/auth/login', { method: 'POST', json: { email, password } });
      const next = new URLSearchParams(window.location.search).get('next');
      window.location.href = next && next.startsWith('/') && !next.startsWith('//') ? next : '/estimates';
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <form className="login" onSubmit={submit}>
      <h1>山形営業所 見積管理</h1>
      <label>ログインID（メールアドレス）</label>
      <input type="text" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus required />
      <label>パスワード</label>
      <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
      {error && <div className="notice error">{error}</div>}
      <button className="primary" disabled={busy} style={{ width: '100%' }}>
        ログイン
      </button>
    </form>
  );
}
