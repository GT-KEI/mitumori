'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/client/api';
import { yen } from '@/lib/format';

interface V {
  version: number;
  savedAt: string;
  savedBy: string;
  submitTotal: number;
}

export default function VersionsPage({ params }: { params: { id: string } }) {
  const router = useRouter();
  const [versions, setVersions] = useState<V[]>([]);
  const [canRestore, setCanRestore] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    api<{ versions: V[]; canRestore: boolean }>(`/api/estimates/${params.id}/versions`)
      .then((r) => {
        setVersions(r.versions);
        setCanRestore(r.canRestore);
      })
      .catch((e) => setError((e as Error).message));
  }, [params.id]);
  useEffect(load, [load]);

  const restore = async (v: number) => {
    if (!confirm(`第${v}版の内容を、新しい版として保存し直しますか？`)) return;
    try {
      await api(`/api/estimates/${params.id}/versions/${v}/restore`, {
        method: 'POST',
        json: { currentVersion: versions[0]?.version },
      });
      router.push(`/estimates/${params.id}`);
    } catch (e) {
      setError((e as Error).message);
      load();
    }
  };

  return (
    <main className="page">
      <div className="toolbar">
        <h1 style={{ margin: 0 }}>版履歴</h1>
        <span className="spacer" />
        <Link className="btn" href={`/estimates/${params.id}`}>
          編集画面へ戻る
        </Link>
      </div>
      {error && <div className="notice error">{error}</div>}
      <table className="grid" style={{ maxWidth: 800 }}>
        <thead>
          <tr>
            <th>版</th>
            <th>保存日時</th>
            <th>保存者</th>
            <th>提出合計</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {versions.map((v, i) => (
            <tr key={v.version}>
              <td className="c">第{v.version}版{i === 0 && '（最新）'}</td>
              <td className="c">{new Date(v.savedAt).toLocaleString('ja-JP')}</td>
              <td>{v.savedBy}</td>
              <td className="r">{yen(v.submitTotal)}</td>
              <td className="c" style={{ whiteSpace: 'nowrap' }}>
                <Link className="btn" href={`/estimates/${params.id}/versions/${v.version}`}>
                  閲覧
                </Link>{' '}
                {canRestore && i > 0 && <button onClick={() => restore(v.version)}>復元</button>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}
