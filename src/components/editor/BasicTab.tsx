'use client';
import { useEffect, useState } from 'react';
import { OPTIONS } from '@/lib/calc/defaults';
import { wareki } from '@/lib/format';
import { api } from '@/lib/client/api';
import { ErrorText, Select, TextInput } from '../fields';
import type { TabProps } from './types';

/** ① 基本情報（見積 N2:O11） */
export function BasicTab({ input, set, readOnly, errors }: TabProps) {
  const b = input.basic;
  const [sugg, setSugg] = useState<{ customerNames: string[]; projectNames: string[] }>({ customerNames: [], projectNames: [] });
  useEffect(() => {
    if (!readOnly) api<typeof sugg>('/api/suggestions').then(setSugg).catch(() => undefined);
  }, [readOnly]);
  const e = (k: string) => errors[`basic.${k}`];

  const text = (k: 'costAddressee' | 'customerName' | 'projectName' | 'projectSite' | 'paymentTerms' | 'validity', max?: number, list?: string) => (
    <div>
      <TextInput
        value={b[k]}
        readOnly={readOnly}
        error={e(k)}
        list={list}
        maxLength={max}
        style={{ width: '100%' }}
        onChange={(v) => set((d) => void (d.basic[k] = v))}
      />
      <ErrorText error={e(k)} />
    </div>
  );

  return (
    <div className="card">
      <div className="form">
        <label>状態</label>
        <div>
          <Select value={b.status} options={OPTIONS.status} disabled={readOnly} onChange={(v) => set((d) => void (d.basic.status = v))} />
        </div>
        <label className="req">原価宛先（GT見積の宛先）</label>
        {text('costAddressee')}
        <label className="req">客先名</label>
        {text('customerName', 200, 'customer-names')}
        <label className="req">提出日</label>
        <div>
          <input
            type="date"
            value={b.submitDate}
            readOnly={readOnly}
            className={e('submitDate') ? 'err-field' : ''}
            onChange={(ev) => set((d) => void (d.basic.submitDate = ev.target.value))}
          />{' '}
          <span className="muted">帳票表示：{wareki(b.submitDate)}</span>
          <ErrorText error={e('submitDate')} />
        </div>
        <label className="req">工法（鑑の2行目）</label>
        <div>
          <Select
            value={b.methodName ?? OPTIONS.methodName[0]}
            options={OPTIONS.methodName}
            disabled={readOnly}
            onChange={(v) => set((d) => void (d.basic.methodName = v))}
          />
          <ErrorText error={e('methodName')} />
        </div>
        <label className="req">工事名</label>
        {text('projectName', 100, 'project-names')}
        <label className="req">工事場所</label>
        {text('projectSite', 100)}
        <label className="req">支払条件</label>
        {text('paymentTerms')}
        <label className="req">見積有効期限</label>
        {text('validity')}
      </div>
      <datalist id="customer-names">
        {sugg.customerNames.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
      <datalist id="project-names">
        {sugg.projectNames.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
    </div>
  );
}
