// 画面・帳票共通の表示形式

/** 金額：カンマ区切り。小数があれば2桁まで。マイナスは「-」 */
export function yen(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '';
  return n.toLocaleString('ja-JP', { maximumFractionDigits: 2 });
}

/** 鑑の金額欄："¥"#,##0- 形式 */
export function yenMark(n: number): string {
  return `¥${yen(Math.round(n))}-`;
}

/** 数量・長さ：小数 digits 桁まで（末尾0なし） */
export function qty(n: number | null | undefined, digits = 2): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '';
  return n.toLocaleString('ja-JP', { maximumFractionDigits: digits });
}

export function pct(rate: number, digits = 1): string {
  return `${(Math.round(rate * 100 * 10 ** digits) / 10 ** digits).toFixed(digits)}％`;
}

/** YYYY-MM-DD → 令和7年12月18日 */
export function wareki(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? '');
  if (!m) return '';
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const key = y * 10000 + mo * 100 + d;
  let era: string;
  let ey: number;
  if (key >= 20190501) {
    era = '令和';
    ey = y - 2018;
  } else if (key >= 19890108) {
    era = '平成';
    ey = y - 1988;
  } else {
    return `${y}年${mo}月${d}日`;
  }
  return `${era}${ey === 1 ? '元' : ey}年${mo}月${d}日`;
}

/** 全角数字・記号を半角に（数値欄の入力補助） */
export function toHalfWidth(s: string): string {
  return s
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[．。]/g, '.')
    .replace(/[－ー―‐−]/g, '-')
    .replace(/[，、]/g, ',')
    .replace(/　/g, ' ');
}

/** 数値欄の文字列 → number（空や不正は null） */
export function parseNum(s: string): number | null {
  const t = toHalfWidth(s).replace(/[,\s％%]/g, '');
  if (t === '' || t === '-') return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** ①〜㊿ */
export function circled(n: number): string {
  if (n >= 1 && n <= 20) return String.fromCharCode(0x2460 + n - 1);
  if (n >= 21 && n <= 35) return String.fromCharCode(0x3251 + n - 21);
  if (n >= 36 && n <= 50) return String.fromCharCode(0x32b1 + n - 36);
  return `(${n})`;
}

/** ファイル名に使えない文字を置き換える */
export function safeFileName(s: string): string {
  return s.replace(/[\\/:*?"<>|\r\n\t]/g, '_').trim();
}

export function todayIso(): string {
  const d = new Date();
  const p = (x: number) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
