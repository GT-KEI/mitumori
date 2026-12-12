'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/client/api';
import type { EstimateDto } from '@/lib/estimate/view';
import { EstimateEditor } from '@/components/editor/EstimateEditor';

type Snap = Pick<EstimateDto, 'input' | 'master' | 'result' | 'internal'>;

/** 過去版の閲覧（読み取り専用） */
export default function VersionViewPage({ params }: { params: { id: string; version: string } }) {
  const [snap, setSnap] = useState<Snap | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api<Snap>(`/api/estimates/${params.id}/versions/${params.version}`)
      .then(setSnap)
      .catch((e) => setError((e as Error).message));
  }, [params.id, params.version]);

  if (error) return <main className="page"><div className="notice error">{error}</div></main>;
  if (!snap) return <main className="page muted">読み込み中…</main>;
  return (
    <>
      <div className="page" style={{ paddingBottom: 0 }}>
        <div className="notice info">
          第{params.version}版の内容を表示しています（変更できません）。{' '}
          <Link href={`/estimates/${params.id}/versions`}>版履歴へ戻る</Link>
        </div>
      </div>
      <EstimateEditor dto={snap} viewOnly title={`${snap.input.basic.projectName}（第${params.version}版）`} />
    </>
  );
}
