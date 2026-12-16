'use client';
import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/client/api';
import { FORMATS, FORMAT_NAMES, METHOD1_NAMES, defaultFormat } from '@/lib/calc/defaults';
import type { EstimateFormat } from '@/lib/calc/types';

const NOTES: Record<EstimateFormat, string> = {
  standard: '数量算定から原価・提出見積を自動で計算します。',
  manual: '内訳（名称・数量・単価）を自由に入力します。単価マスタは使いません。',
};

/** 新規作成：見積の形式を選ぶ（既定はマスタ METHOD_0） */
export function NewEstimateDialog({ onCreate, onClose }: { onCreate: (f: EstimateFormat) => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [format, setFormat] = useState<EstimateFormat>('standard');
  const touched = useRef(false);

  useEffect(() => {
    ref.current?.showModal();
    api<{ items: { code: string; name: string }[] }>('/api/masters/company')
      .then((r) => {
        if (!touched.current) setFormat(defaultFormat(r.items));
      })
      .catch(() => undefined);
  }, []);

  return (
    <dialog ref={ref} className="dialog" onClose={onClose} aria-label="見積の形式を選ぶ">
      <h2 style={{ marginTop: 0 }}>新規作成：見積の形式</h2>
      <div className="choices">
        {FORMATS.map((f) => (
          <label key={f} className={`choice ${f === format ? 'active' : ''}`}>
            <input
              type="radio"
              name="format"
              checked={f === format}
              onChange={() => {
                touched.current = true;
                setFormat(f);
              }}
            />
            <span>
              <strong>{FORMAT_NAMES[f]}</strong>
              <span className="muted">METHOD_0：{METHOD1_NAMES[f]}</span>
              <span>{NOTES[f]}</span>
            </span>
          </label>
        ))}
      </div>
      <p className="muted" style={{ fontSize: 12 }}>
        形式は作成後に変更できません。
      </p>
      <div className="toolbar" style={{ justifyContent: 'flex-end', marginBottom: 0 }}>
        <button onClick={() => ref.current?.close()}>キャンセル</button>
        <button className="primary" onClick={() => onCreate(format)}>
          作成
        </button>
      </div>
    </dialog>
  );
}
