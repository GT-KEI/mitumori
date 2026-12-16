'use client';
import { Fragment, useEffect, useState } from 'react';
import { FORMAT_NAMES, OPTIONS, manualMethodsOf, personCaption, standardMethodsOf, type PersonRole } from '@/lib/calc/defaults';
import { isBlankManual, sameManualLines } from '@/lib/calc/manual';
import { conditionsOf, manualLinesOf } from '@/lib/calc/master';
import type { MethodPair } from '@/lib/calc/types';
import { wareki } from '@/lib/format';
import { api } from '@/lib/client/api';
import { ErrorText, Select, TextInput } from '../fields';
import type { TabProps } from './types';

/** ① 基本情報（見積 N2:O11） */
export function BasicTab({ input, set, master, readOnly, errors }: TabProps) {
  const b = input.basic;
  const manual = input.format === 'manual';
  const [sugg, setSugg] = useState<{ customerNames: string[]; projectNames: string[] }>({ customerNames: [], projectNames: [] });
  useEffect(() => {
    if (!readOnly) api<typeof sugg>('/api/suggestions').then(setSugg).catch(() => undefined);
  }, [readOnly]);
  // 担当者の選択肢＝担当者印マスタの担当者名
  const [persons, setPersons] = useState<string[]>([]);
  useEffect(() => {
    if (!readOnly) api<{ names: string[] }>('/api/person-stamps?names=1').then((r) => setPersons(r.names)).catch(() => undefined);
  }, [readOnly]);
  const person = (role: PersonRole) => {
    const k = role === 'cost' ? 'costPerson' : 'submitPerson';
    const v = b[k] ?? '';
    // マスタから消えた・名前が変わった担当者も、保存済みの値は選択肢に残して表示する
    const opts = v && !persons.includes(v) ? [...persons, v] : persons;
    return (
      <div>
        <select value={v} disabled={readOnly} onChange={(ev) => set((d) => void (d.basic[k] = ev.target.value))}>
          <option value="">（未選択）</option>
          {opts.map((n) => (
            <option key={n} value={n}>
              {n}
              {persons.includes(n) ? '' : '（マスタに無し）'}
            </option>
          ))}
        </select>
        <ErrorText error={e(k)} />
      </div>
    );
  };
  const e = (k: string) => errors[`basic.${k}`];

  const method: string = b.methodName ?? (manual ? '' : standardMethodsOf(master)[0]);
  // 手入力用：METHOD_1 を選ぶと、その下に登録した METHOD_2 だけを選べる（工法表記マスタ）
  const method1 = b.method1Name ?? '';
  const manualMethods = manualMethodsOf(master);
  const methodsUnder = (name: string) => manualMethods.find((m) => m.name === name)?.methods ?? [];
  const keepOrFirst = (names: readonly string[]) => (names.includes(method) ? method : names[0] ?? '');
  // リストに無い値（未選択・マスタから削除した工法など）が入っている見積は、その値も選択肢に出す
  const withCurrent = (names: readonly string[], cur: string) => (names.includes(cur) ? names : [cur, ...names]);
  /**
   * 工法を変えたら見積条件（手入力用は見積内訳も）をその工法の初期内容に替える。編集済みのときは確認する。
   * 新しい工法の内容がマスタに無い（未登録の）ときは、今の内容を残す
   */
  const changeMethod = (to: MethodPair) => {
    const same = (x: string[], y: string[]) => x.length === y.length && x.every((t, i) => t === y[i]);
    const cur = master ? conditionsOf(master, b) : [];
    const next = master ? conditionsOf(master, to) : [];
    const replace =
      next.length > 0 &&
      !same(cur, next) &&
      !same(input.conditions, next) &&
      (same(input.conditions, cur) ||
        !input.conditions.length ||
        confirm('見積条件が編集されています。新しい工法の初期文に置き換えますか？\n\n［OK］置き換える（編集内容は失われます）\n［キャンセル］今の見積条件のままにする'));
    const lines = input.manual?.lines ?? [];
    const nextLines = manual && master ? manualLinesOf(master, to) : [];
    const replaceLines =
      nextLines.length > 0 &&
      !sameManualLines(lines, nextLines) &&
      (isBlankManual(lines) ||
        sameManualLines(lines, manualLinesOf(master!, b)) ||
        confirm('見積内訳が入力されています。新しい工法の内訳明細書（マスタ）に置き換えますか？\n\n［OK］置き換える（入力内容は失われます。値引きは残ります）\n［キャンセル］今の見積内訳のままにする'));
    set((d) => {
      Object.assign(d.basic, to);
      if (replace) d.conditions = [...next];
      if (replaceLines) d.manual = { lines: nextLines.map((l) => ({ ...l })), discount: d.manual?.discount ?? 0 };
    });
  };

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
        <label>見積の形式</label>
        <div>{FORMAT_NAMES[input.format ?? 'standard']}</div>
        {!manual && (
          <>
            <label className="req">原価宛先（GT見積の宛先）</label>
            {text('costAddressee')}
          </>
        )}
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
        {manual && (
          <>
            <label className="req">工法説明1</label>
            <div>
              <Select
                value={method1}
                options={withCurrent(manualMethods.map((m) => m.name), method1)}
                labels={{ '': '（選んでください）' }}
                disabled={readOnly}
                onChange={(name) => changeMethod({ method1Name: name, methodName: keepOrFirst(methodsUnder(name)) })}
              />
              <ErrorText error={e('method1Name')} />
            </div>
          </>
        )}
        <label className="req">{manual ? '工法説明2' : '工法説明2（鑑の2行目）'}</label>
        <div>
          <Select
            value={method}
            options={withCurrent(manual ? methodsUnder(method1) : standardMethodsOf(master), method)}
            labels={{ '': '（選んでください）' }}
            disabled={readOnly}
            onChange={(name) => changeMethod(manual ? { method1Name: method1, methodName: name } : { methodName: name })}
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
        {/* 手入力用は表紙の印欄と同じ並び（見積担当・積算担当） */}
        {(manual ? (['submit', 'cost'] as const) : (['cost', 'submit'] as const)).map((role) => (
          <Fragment key={role}>
            <label>{personCaption(input.format, role)}</label>
            {person(role)}
          </Fragment>
        ))}
      </div>
      {!readOnly && !persons.length && (
        <p className="muted" style={{ fontSize: 12, margin: '8px 0 0' }}>
          担当者はマスタ管理の「担当者印」で登録すると選べるようになります。
        </p>
      )}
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
