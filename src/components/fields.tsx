'use client';
import { useEffect, useState, type CSSProperties } from 'react';
import { parseNum, qty, toHalfWidth } from '@/lib/format';

interface NumProps {
  value: number | null;
  onChange: (v: number | null) => void;
  readOnly?: boolean;
  error?: string;
  digits?: number;
  style?: CSSProperties;
  /** 表示倍率（率を％で表示するときは 100） */
  scale?: number;
  suffix?: string;
  className?: string;
}

const fmt = (v: number | null, scale: number, digits: number) => (v === null ? '' : qty(v * scale, digits));

/** 数値欄：全角数字を半角に変換し、確定時にカンマ区切りで表示 */
export function NumInput({ value, onChange, readOnly, error, digits = 4, style, scale = 1, suffix, className }: NumProps) {
  const [text, setText] = useState(fmt(value, scale, digits));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) setText(fmt(value, scale, digits));
  }, [value, focused, scale, digits]);

  const commit = (t: string) => {
    const n = parseNum(t);
    // 率は ×100 で入力するので割り戻すとき浮動小数点誤差を丸める
    const v = n === null ? null : scale === 1 ? n : Number((n / scale).toPrecision(12));
    onChange(v);
  };

  const input = (
    <input
      className={`num ${error ? 'err-field' : ''} ${className ?? ''}`}
      inputMode="decimal"
      value={text}
      readOnly={readOnly}
      title={error}
      style={style}
      onFocus={() => {
        setFocused(true);
        setText(value === null ? '' : String(Number((value * scale).toPrecision(12))));
      }}
      onChange={(e) => {
        const t = toHalfWidth(e.target.value);
        setText(t);
        commit(t);
      }}
      onBlur={() => setFocused(false)}
    />
  );
  if (!suffix) return input;
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
      {input}
      <span>{suffix}</span>
    </span>
  );
}

/** 整数欄（null は 0 扱い） */
export function IntInput(props: Omit<NumProps, 'value' | 'onChange'> & { value: number; onChange: (v: number) => void }) {
  return <NumInput {...props} digits={0} onChange={(v) => props.onChange(v === null ? 0 : Math.trunc(v))} />;
}

export function TextInput({
  value,
  onChange,
  readOnly,
  error,
  list,
  maxLength,
  style,
}: {
  value: string;
  onChange: (v: string) => void;
  readOnly?: boolean;
  error?: string;
  list?: string;
  maxLength?: number;
  style?: CSSProperties;
}) {
  return (
    <input
      className={error ? 'err-field' : ''}
      value={value}
      readOnly={readOnly}
      title={error}
      list={list}
      maxLength={maxLength}
      style={style}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

export function Select<T extends string>({
  value,
  options,
  onChange,
  disabled,
  labels,
}: {
  value: T;
  options: readonly T[];
  onChange: (v: T) => void;
  disabled?: boolean;
  labels?: Record<string, string>;
}) {
  return (
    <select value={value} disabled={disabled} onChange={(e) => onChange(e.target.value as T)}>
      {options.map((o) => (
        <option key={o} value={o}>
          {labels?.[o] ?? (o === '' ? '（空欄）' : o)}
        </option>
      ))}
    </select>
  );
}

export function ErrorText({ error }: { error?: string }) {
  return error ? <div className="err-text">{error}</div> : null;
}
