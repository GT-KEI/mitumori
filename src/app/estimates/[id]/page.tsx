'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/client/api';
import type { EstimateDto } from '@/lib/estimate/view';
import { EstimateEditor } from '@/components/editor/EstimateEditor';

export default function EstimateEditPage({ params }: { params: { id: string } }) {
  const [dto, setDto] = useState<EstimateDto | null>(null);
  const [error, setError] = useState('');
  const [loadNo, setLoadNo] = useState(0);

  const load = useCallback(() => {
    api<EstimateDto>(`/api/estimates/${params.id}`)
      .then((d) => {
        setDto(d);
        setLoadNo((n) => n + 1);
      })
      .catch((e) => setError((e as Error).message));
  }, [params.id]);

  useEffect(load, [load]);

  if (error) return <main className="page"><div className="notice error">{error}</div></main>;
  if (!dto) return <main className="page muted">読み込み中…</main>;
  return (
    <EstimateEditor
      key={loadNo}
      dto={dto}
      title={`${dto.estimateNo} ${dto.input.basic.projectName || '（工事名未入力）'}`}
      onReload={load}
    />
  );
}
