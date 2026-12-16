// 帳票 A〜J の HTML（F＝数量算定表、G＝見積条件、H＝原価計算、I・J＝手入力用の表紙・内訳明細書）（要領書 8章）。画面プレビューとPDFで同じHTMLを使う
import type { CalcResult, EstimateFormat, EstimateInput, EstimateLine, ManualLineInput, MasterSnapshot } from '../calc/types';
import { METHOD0_NAMES, STANDARD_METHOD1 } from '../calc/defaults';
import { MANUAL_PAGE_LINES, manualPages } from '../calc/manual';
import { companyOf } from '../calc/master';
import { COST_SHEET_ROWS, calcCostSheet, type CostSheetRowDef, type CostSheetValues } from '../calc/costSheet';
import { circled, pct, qty, wareki, yen, yenMark } from '../format';

export type ReportKind = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H' | 'I' | 'J';
/** GT⇔ES見積形式の帳票（この順に出力する） */
export const ALL_KINDS: ReportKind[] = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
/** 手入力用の帳票（この順に出力する。数量算定表 F・見積条件 G・原価 H は共通） */
export const MANUAL_REPORT_KINDS: ReportKind[] = ['I', 'J', 'F', 'G', 'H'];
/** 見積の形式で出力できる帳票 */
export const kindsOf = (format: EstimateFormat | undefined) => (format === 'manual' ? MANUAL_REPORT_KINDS : ALL_KINDS);
/** 閲覧者が出力できる帳票（数量算定表は単価・金額を含まないので可） */
export const VIEWER_KINDS: ReportKind[] = ['D', 'E', 'F', 'G', 'I', 'J'];

export const REPORT_SETS = [
  { id: 'gtnet', name: 'グランドテックNET提出', kinds: ['A', 'B', 'F', 'G'] as ReportKind[] },
  { id: 'customer', name: '客先提出 遠藤ソイルNET', kinds: ['D', 'E', 'F', 'G'] as ReportKind[] },
  { id: 'gt', name: '客先提出 グランドテックNET', kinds: ['C', 'E', 'F', 'G'] as ReportKind[] },
  { id: 'internal', name: '社内確認用', kinds: ALL_KINDS },
  { id: 'genka', name: 'グランドテック原価', kinds: ['H'] as ReportKind[] },
];

/** 御見積書は客先に渡すので、社内用の原価 H は入れない */
export const MANUAL_REPORT_SETS = [
  { id: 'manual', name: '御見積書', kinds: ['I', 'J', 'G'] as ReportKind[] },
  { id: 'manual-quantity', name: '(柱状)数量査定表', kinds: ['F'] as ReportKind[] },
  { id: 'genka', name: 'グランドテック原価', kinds: ['H'] as ReportKind[] },
];
export const setsOf = (format: EstimateFormat | undefined) => (format === 'manual' ? MANUAL_REPORT_SETS : REPORT_SETS);

export const REPORT_NAMES: Record<ReportKind, string> = {
  A: '見積表紙(グランドテックNET)',
  B: '内訳明細書(グランドテックNET)',
  C: '見積表紙(グランドテック→客先)',
  D: '見積表紙(遠藤ソイル→客先)',
  E: '内訳明細書(客先)',
  F: '数量算定表',
  G: '見積条件',
  H: '原価(グランドテック用)',
  I: '見積表紙(手入力用)',
  J: '内訳明細書(手入力用)',
};

const esc = (s: string | number | null | undefined) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const CSS = `
@font-face { font-family: 'UCMincho'; src: url('/fonts/ipaexm.ttf') format('truetype'), local('IPAexMincho'), local('IPAex明朝'); }
@font-face { font-family: 'UCGothic'; src: url('/fonts/ipaexg.ttf') format('truetype'), local('IPAexGothic'), local('IPAexゴシック'); }
@page { size: A4 landscape; margin: 19mm 18mm; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
body { font-family: 'UCMincho', 'Yu Mincho', 'MS Mincho', serif; font-size: 10.5pt; color: #000; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.g { font-family: 'UCGothic', 'Yu Gothic', 'MS Gothic', sans-serif; }
.sheet { page-break-after: always; break-after: page; position: relative; }
.sheet:last-child { page-break-after: auto; break-after: auto; }
.screen .sheet { width: 297mm; min-height: 210mm; padding: 19mm 18mm; margin: 0 auto 12px; background: #fff; box-shadow: 0 1px 4px rgba(0,0,0,.25); }
.screen { background: #e5e5e5; padding: 12px 0; }
.title { text-align: center; font-size: 20pt; font-weight: bold; letter-spacing: .3em; margin: 0 0 8mm; }
.date { position: absolute; top: 0; right: 0; }
.screen .date { top: 19mm; right: 18mm; }
.no { position: absolute; top: 0; right: 0; font-size: 11pt; }
.screen .no { top: 19mm; right: 18mm; }
.addressee { font-size: 15pt; text-decoration: underline; margin: 4mm 0 6mm; white-space: pre; }
.cover { display: flex; gap: 10mm; }
.cover .left { flex: 1.3; }
.cover .right { flex: 1; padding-top: 18mm; }
.lead { margin: 0 0 4mm; }
.amount { display: flex; align-items: baseline; gap: 6mm; border-bottom: 1.5px solid #000; padding-bottom: 1mm; width: 150mm; }
.amount .label { font-size: 12pt; }
.amount .value { font-size: 26pt; font-weight: bold; }
.tax { font-size: 9.5pt; margin: 1mm 0 6mm; }
.method { margin: 0 0 4mm; line-height: 1.6; }
/* 工事名などの表は、下線を用紙の右端まで引くため鑑の左右の列の下に全幅で置く */
table.spec { border-collapse: collapse; width: 100%; margin-top: 4mm; }
table.spec th, table.spec td { border-bottom: 1px solid #000; padding: 2mm 2mm; text-align: left; vertical-align: top; }
table.spec th { width: 32mm; font-weight: normal; }
.issuer { line-height: 1.6; padding-left: 4em; } /* 発行者欄（社名・住所・TEL・FAX・社印・担当者印）は4文字分右へ */
/* 社印は社名の最後の1文字に重ねる（社名の右端から約1文字分＝5mm 左に寄せ、上下は社名の中央） */
.issuer .nm { position: relative; display: inline-block; }
.stamp { position: absolute; left: calc(100% - 5mm); top: 50%; margin-top: -12mm; width: 24mm; height: 24mm; mix-blend-mode: multiply; opacity: .9; pointer-events: none; }
.stamp img, .stamp svg { width: 100%; height: 100%; object-fit: contain; display: block; }
.issuer .name { font-size: 13pt; font-weight: bold; }
.issuer .sub { margin-top: 3mm; }
/* 原価計算（帳票H） */
table.cs { border-collapse: collapse; margin-top: 3mm; font-size: 9pt; }
table.cs th, table.cs td { border: 1px solid #000; padding: 0.6mm 2mm; white-space: nowrap; }
table.cs thead th { background: #eee; }
table.cs tbody th { text-align: left; font-weight: normal; }
table.cs tr.sec th { background: #f3f3f3; font-weight: bold; }
table.cs tr.em th, table.cs tr.em td { font-weight: bold; }
table.cs td.tot { background: #f7f7f7; }
table.cs td { min-width: 20mm; }
table.cs td.r { text-align: right; }
table.cs td.note { white-space: normal; max-width: 40mm; font-size: 8pt; }
table.cs td.c, table.cs thead th { text-align: center; }
.net { margin: 0 0 5mm; font-size: 13pt; } /* 社名（.issuer .name）と同じ大きさ */
/* 担当者印欄（FAXの下に四角い枠を並べ、押印時は枠の中に担当者印を入れる） */
/* TEL と FAX を2列に分け、担当者印欄を FAX の列（書き出し位置）に置く */
.telfax { display: grid; grid-template-columns: max-content max-content; }
.persons { display: flex; margin-top: 4mm; }
.persons .p { width: 22mm; border: 1px solid #000; text-align: center; }
.persons .p + .p { margin-left: -1px; }
.persons .cap { font-size: 8pt; border-bottom: 1px solid #000; padding: 0.5mm 0; }
.persons .box { height: 22mm; display: flex; align-items: center; justify-content: center; }
.persons .box img { width: 15.2mm; height: 15.2mm; object-fit: contain; mix-blend-mode: multiply; opacity: .9; }
.net td { padding: 1mm 4mm 1mm 0; }
.net td.v { text-align: right; }
table.detail { border-collapse: collapse; width: 100%; font-size: 9.5pt; }
table.detail th, table.detail td { border: 1px solid #000; padding: 1.2mm 1.5mm; }
table.detail thead { display: table-header-group; }
table.detail tr { page-break-inside: avoid; break-inside: avoid; }
table.detail th { font-weight: normal; text-align: center; background: #f2f2f2; }
table.detail td.r { text-align: right; white-space: nowrap; }
table.detail td.c { text-align: center; }
table.detail tr.total td { font-weight: bold; }
/* 内訳明細書：各行を1行に収める（折り返さない。はみ出すセルは fitCells で文字を縮める） */
table.detail.lines { table-layout: fixed; }
table.detail.lines th, table.detail.lines td { white-space: nowrap; overflow: hidden; }
/* 手入力用：表紙の工事仕様の表と、内訳の見出し・小計の行 */
.manual-cover .title { margin-bottom: 5mm; }
.manual-cover .cover .right { padding-top: 5mm; }
.manual-cover table.spec th, .manual-cover table.spec td { padding: 1.3mm 2mm; }
.summary { margin-top: 4mm; }
.summary .cap { margin: 0 0 1mm; }
.summary table.detail th, .summary table.detail td { padding: 1mm 1.5mm; }
table.detail tr.em td { font-weight: bold; }
/* 手入力用の内訳：1ページ15行＋合計。空欄の行も同じ高さにする */
table.detail.fixed15 tr { height: 8mm; }
.project { margin: 0 0 3mm; position: relative; }
.project .page { position: absolute; right: 0; top: 0; background: #fff; padding-left: 3mm; }
ol.cond { list-style: none; padding: 0; margin: 0; line-height: 1.8; }
ol.cond li { display: flex; gap: 2mm; }
ol.cond .n { flex: 0 0 7mm; }
table.qty { font-size: 8.5pt; }
table.qty th { padding: 1mm 1mm; }
table.qty td { padding: 1mm 1.2mm; }
.qsum { display: flex; gap: 8mm; margin-top: 5mm; align-items: flex-start; break-inside: avoid; page-break-inside: avoid; }
/* 明細が14行以上のときは行を詰めて1ページに収める */
.dense .title { margin-bottom: 4mm; }
.dense table.detail { font-size: 8pt; }
.dense table.detail th, .dense table.detail td { padding-top: .5mm; padding-bottom: .5mm; }
.dense .qsum { margin-top: 3mm; }
.qsum table.detail { width: auto; }
.qsum table.detail th { text-align: left; padding-right: 4mm; }
.qsum table.detail thead th { text-align: center; }
`;

/** 手入力用の表紙の自社名（会社情報マスタの会社）。出力のたびに選ぶ。先頭が既定 */
export const ISSUERS = [
  { id: 'gt-yamagata', name: 'グランドテック山形営業所', code: 'GT', withBranch: true },
  { id: 'gt', name: 'グランドテック本社', code: 'GT', withBranch: false },
  { id: 'endo', name: '遠藤ソイル', code: 'ENDO', withBranch: false },
] as const;
export type Issuer = (typeof ISSUERS)[number];
export const issuerOf = (id: string | null | undefined): Issuer | undefined => ISSUERS.find((x) => x.id === id);

export interface ReportData {
  estimateNo: string;
  version: number;
  input: EstimateInput;
  master: MasterSnapshot;
  result: CalcResult;
  /** 会社コード → 印影画像（data URI）。無い会社は社名から角印を自動生成 */
  stamps?: Record<string, string>;
  /** 現場担当（cost）・営業担当（submit）の担当者印（data URI）。押印する担当だけ入れる */
  personStamps?: Partial<Record<PersonRole, string>>;
  /** C・D に載せる NET（省略時は両方載せる） */
  net?: { gt: boolean; endo: boolean };
  /** 手入力用の表紙 I の自社名（省略時は ISSUERS の先頭） */
  issuer?: Issuer;
  /** 手入力用の表紙 I に、原価計算の原価計を載せる（社内用。省略時は載せない） */
  genka?: boolean;
}

/** 原価計算の「原価計」を表紙に載せるときの名称 */
export const GENKA_LABEL = '当社NET(税抜)';
/** 原価計算の「原価計」（全列の合計） */
export const genkaTotal = (d: ReportData) => calcCostSheet(d.input.costSheet).total.total;

/** 社名から朱色の角印（SVG）を作る。右の列から縦書き */
function autoStamp(name: string): string {
  const chars = [...`${name}之印`.replace(/\s/g, '')];
  const cols = Math.max(2, Math.ceil(Math.sqrt(chars.length)));
  const rows = Math.ceil(chars.length / cols);
  const size = 100;
  const pad = 9;
  const cw = (size - pad * 2) / cols;
  const ch = (size - pad * 2) / rows;
  const fs = Math.min(cw, ch) * 0.92;
  const texts = chars
    .map((c, i) => {
      const col = Math.floor(i / rows);
      const row = i % rows;
      // 文字数が足りない最後の列は縦方向の中央に寄せる
      const inCol = Math.min(rows, chars.length - col * rows);
      const x = size - pad - cw * (col + 0.5);
      const y = pad + ch * (row + 0.5 + (rows - inCol) / 2);
      return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-size="${fs.toFixed(1)}" text-anchor="middle" dominant-baseline="central">${esc(c)}</text>`;
    })
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" fill="#d7262b" font-family="UCMincho, 'Yu Mincho', 'MS Mincho', serif" font-weight="bold">
<rect x="3" y="3" width="${size - 6}" height="${size - 6}" fill="none" stroke="#d7262b" stroke-width="4"/>
<rect x="6.5" y="6.5" width="${size - 13}" height="${size - 13}" fill="none" stroke="#d7262b" stroke-width="1"/>${texts}</svg>`;
}

function stampHtml(d: ReportData, code: string, name: string) {
  if (!d.stamps) return '';
  const src = d.stamps[code];
  const inner = src ? `<img src="${esc(src)}" alt="">` : autoStamp(name);
  return `<span class="stamp">${inner}</span>`;
}

export function company(m: MasterSnapshot, code: string) {
  const c = companyOf(m, code);
  return c ?? { code, name: '', address: '', tel: '', fax: '' };
}

/** 工法表記：1行目はマスタ METHOD_1、2行目は見積ごとに選んだ工法（未設定ならマスタ METHOD_2） */
/** 鑑の2行目・帳票Bに出す工法名（見積で選んだもの。無ければマスタ METHOD_2） */
export function methodName(d: ReportData) {
  if (d.input.format === 'manual') return d.input.basic.methodName ?? ''; // 工法が空で作った手入力用の見積は、何も出さない
  return d.input.basic.methodName || company(d.master, 'METHOD_2').name;
}

/** 鑑の1行目の工法表記。METHOD_1 に「手入力」を選べた頃の見積は標準の表記にする */
export function method1Name(d: ReportData) {
  const name = company(d.master, 'METHOD_1').name;
  return name === METHOD0_NAMES.manual ? STANDARD_METHOD1 : name;
}

function methodBlock(d: ReportData) {
  if (d.input.format === 'manual') return ''; // 手入力用は【工事仕様】の表に工法が出るので付けない
  const a = method1Name(d);
  const b = methodName(d);
  return `<div class="method">${esc(a)}<br>${esc(b)}</div>`;
}

function specTable(d: ReportData) {
  const b = d.input.basic;
  return `<table class="spec">
<tr><th>工 事 名</th><td>${esc(b.projectName)}</td></tr>
<tr><th>工事場所</th><td>${esc(b.projectSite)}</td></tr>
<tr><th>支払条件</th><td>${esc(b.paymentTerms)}</td></tr>
<tr><th>見積有効期限</th><td>${esc(b.validity)}</td></tr>
</table>`;
}

/** 住所は2行まで（マスタの改行どおりに印字） */
const addr = (s: string) => esc(s).replace(/\r?\n/g, '<br>');

/** TEL・FAX の行。below は FAX の書き出し位置にそろえて次の行に置く（担当者印欄） */
function telFax(tel: string, fax: string, below = '') {
  return `<div class="telfax"><span>TEL ${esc(tel)}　</span><span>FAX ${esc(fax)}</span>${below ? `<span></span>${below}` : ''}</div>`;
}

function issuerBlock(d: ReportData, code: string, withBranch: boolean, below = '') {
  const m = d.master;
  const c = company(m, code);
  let html = `<div class="issuer"><div class="name g"><span class="nm">${esc(c.name)}${stampHtml(d, code, c.name)}</span></div>
<div>${addr(c.address)}</div>`;
  if (withBranch) {
    const y = company(m, 'GT_YAMAGATA');
    html += telFax(c.tel, c.fax);
    html += `<div class="sub">${esc(y.name)}</div><div>${addr(y.address)}</div>${telFax(y.tel, y.fax, below)}`;
  } else {
    html += telFax(c.tel, c.fax, below);
  }
  return html + '</div>';
}

export type PersonRole = 'cost' | 'submit';
const PERSON_CAPTION: Record<PersonRole, string> = { cost: '現場担当', submit: '営業担当' };
/** 手入力用の表紙での見出し */
const MANUAL_PERSON_CAPTION: Record<PersonRole, string> = { cost: '積算担当', submit: '見積担当' };
/** 担当者印欄の見出し */
export const personCaption = (d: ReportData, role: PersonRole) => (d.input.format === 'manual' ? MANUAL_PERSON_CAPTION : PERSON_CAPTION)[role];

/** 担当者印欄。枠は常に出し、押印時に担当者印があれば枠の中に入れる */
function personsHtml(d: ReportData, roles: PersonRole[]) {
  if (!roles.length) return '';
  const cells = roles
    .map((r) => {
      const src = d.personStamps?.[r];
      const img = src ? `<img src="${esc(src)}" alt="">` : '';
      return `<div class="p"><div class="cap">${personCaption(d, r)}</div><div class="box">${img}</div></div>`;
    })
    .join('');
  return `<div class="persons">${cells}</div>`;
}

function cover(
  d: ReportData,
  addressee: string,
  amount: number,
  issuerCode: string,
  withBranch: boolean,
  extra = '',
  opts: { titleSuffix?: string; amountLabel?: string; afterTax?: string; persons?: PersonRole[]; bottom?: string; cls?: string } = {},
) {
  return `<section class="sheet ${opts.cls ?? ''}">
<div class="date">${esc(wareki(d.input.basic.submitDate))}</div>
<h1 class="title g">御　見　積　書${opts.titleSuffix ? `<span style="letter-spacing:0">${esc(opts.titleSuffix)}</span>` : ''}</h1>
<div class="cover">
  <div class="left">
    <div class="addressee">${esc(`　${addressee}  御中　`)}</div>
    <p class="lead">下記の通り御見積申し上げます。</p>
    <div class="amount"><span class="label">${esc(opts.amountLabel ?? '御見積金額')}</span><span class="value g">${esc(yenMark(amount))}</span></div>
    <div class="tax">(消費税は含まれておりません)</div>
    ${opts.afterTax ?? ''}
    ${methodBlock(d)}
  </div>
  <div class="right">
    ${issuerBlock(d, issuerCode, withBranch, personsHtml(d, opts.persons ?? []))}
    ${extra}
  </div>
</div>
${specTable(d)}
${opts.bottom ?? ''}
</section>`;
}

function netTable(rows: [string, string][]) {
  return `<table class="net">${rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td class="v">${esc(v)}</td></tr>`).join('')}</table>`;
}

/** 数量0の行は帳票から省く（画面の内訳には残す） */
/** 工事名の行（帳票 B・E・F・G は後ろに工法名も出す）。page は右端に出すページ数 */
function projectLine(d: ReportData, withMethod: boolean, page = '') {
  const method = withMethod && methodName(d) ? `　　工法：${esc(methodName(d))}` : '';
  return `<div class="project">工事名：${esc(d.input.basic.projectName)}${method}${page ? `<span class="page">${esc(page)}</span>` : ''}</div>`;
}

function detail(d: ReportData, lines: EstimateLine[], total: number, showNo: boolean, showMethod = false, titleSuffix = '') {
  const body = lines
    .filter((l) => l.qty !== 0)
    .map(
      (l) => `<tr>
<td>${esc(l.name)}</td><td>${esc(l.spec)}</td><td class="c">${esc(l.unit)}</td>
<td class="r">${esc(qty(l.qty))}</td><td class="r">${esc(yen(l.unitPrice))}</td><td class="r">${esc(yen(l.amount))}</td><td>${esc(l.remark)}</td>
</tr>`,
    )
    .join('');
  // 列幅：1行に収めるため、数字だけの金額列を詰めて名称・仕様・備考に回す（名称20・仕様29・単位6・数量8・単価11・金額14・備考12）
  return `<section class="sheet">
${showNo ? '<div class="no">№１</div>' : ''}
<h1 class="title g">内　訳　明　細　書${titleSuffix ? `<span style="letter-spacing:0">${esc(titleSuffix)}</span>` : ''}</h1>
${projectLine(d, showMethod)}
<table class="detail lines">
${DETAIL_HEAD}
<tbody>${body}
<tr class="total"><td class="c" colspan="5">合　　計</td><td class="r g">${esc(yen(total))}</td><td></td></tr>
</tbody></table>
</section>`;
}

const DETAIL_HEAD = `<colgroup><col style="width:20%"><col style="width:29%"><col style="width:6%"><col style="width:8%"><col style="width:11%"><col style="width:14%"><col style="width:12%"></colgroup>
<thead><tr><th>名　称</th><th>仕　様</th><th>単位</th><th>数　量</th><th>単　価</th><th>金　額</th><th>備　考</th></tr></thead>`;

/** 手入力用の表紙の工事仕様に出す名称：工法説明1 と 工法説明2 を1行ずつ（どちらも無ければ工事名） */
export function manualSummaryName(d: ReportData): string[] {
  const names = [d.input.basic.method1Name, methodName(d)].filter((x): x is string => !!x);
  return names.length ? names : [d.input.basic.projectName];
}

/** 手入力用の表紙。下に工事仕様の表（ひな形「見積書」の C19:Q27）を置く。値引きの行は値引きがあるときだけ */
function manualCover(d: ReportData) {
  const m = d.result.manual!;
  const discount = m.discount
    ? `<tr><td>値引き</td><td></td><td></td><td></td><td class="r">${esc(yen(m.discount))}</td><td></td></tr>`
    : '';
  const bottom = `<div class="summary"><div class="cap">【工事仕様】</div>
<table class="detail lines">
<colgroup><col style="width:40%"><col style="width:8%"><col style="width:6%"><col style="width:13%"><col style="width:15%"><col style="width:18%"></colgroup>
<thead><tr><th>名称・規格</th><th>数　量</th><th>単位</th><th>単　価</th><th>金　額</th><th>備　考</th></tr></thead>
<tbody><tr><td>${manualSummaryName(d).map(esc).join('<br>')}</td><td class="r">1</td><td class="c">式</td><td></td><td class="r">${esc(yen(m.detailTotal))}</td><td>別紙内訳明細書参照</td></tr>
${discount}
<tr class="total"><td class="c" colspan="4">合　　計</td><td class="r g">${esc(yen(m.total))}</td><td></td></tr>
</tbody></table></div>`;
  const { code, withBranch } = d.issuer ?? ISSUERS[0];
  return cover(d, d.input.basic.customerName, m.total, code, withBranch, '', {
    afterTax: d.genka ? netTable([[GENKA_LABEL, yenMark(genkaTotal(d))]]) : '',
    persons: ['submit', 'cost'], // 客先に出す表紙なので D と同じ並び
    bottom,
    cls: 'manual-cover',
  });
}

/** 内訳明細書のページ表記（1 / 3）。1ページだけなら出さない */
export const pageText = (k: number, pages: number) => (pages > 1 ? `${k + 1} / ${pages}` : '');

/** 手入力用の内訳明細書。見出し・途中の空行も入力どおりに出す。1ページ15行（manualPages）。合計の行は最後のページの15行の下に付ける */
function manualDetail(d: ReportData) {
  const m = d.result.manual!;
  const row = (l: ManualLineInput, i: number) => {
    const amount = esc(yen(m.lines[i]?.amount));
    if (l.kind === 'item') {
      return `<tr><td>${esc(l.name)}</td><td>${esc(l.spec)}</td><td class="c">${esc(l.unit)}</td><td class="r">${esc(qty(l.qty, 3))}</td>
<td class="r">${esc(yen(l.unitPrice))}</td><td class="r">${amount}</td><td>${esc(l.remark)}</td></tr>`;
    }
    const text = l.spec ? `${l.name}　${l.spec}` : l.name;
    return `<tr class="${l.kind === 'heading' ? '' : 'em'}"><td colspan="2">${esc(text)}</td><td></td><td></td><td></td><td class="r">${amount}</td><td>${esc(l.remark)}</td></tr>`;
  };
  const total = `<tr class="total"><td class="c" colspan="5">合　　計</td><td class="r g">${esc(yen(m.detailTotal))}</td><td></td></tr>`;
  return manualPages(d.input.manual)
    .map(
      (lines, k, pages) => `<section class="sheet">
<h1 class="title g">内　訳　明　細　書</h1>
${projectLine(d, true, pageText(k, pages.length))}
<table class="detail lines fixed15">
${DETAIL_HEAD}
<tbody>${lines.map((l, i) => row(l, k * MANUAL_PAGE_LINES + i)).join('')}
${k === pages.length - 1 ? total : ''}
</tbody></table>
</section>`,
    )
    .join('\n');
}

function conditions(d: ReportData) {
  const items = d.input.conditions
    .filter((t) => t.trim())
    .map((t, i) => `<li><span class="n">${circled(i + 1)}</span><span>${esc(t)}</span></li>`)
    .join('');
  return `<section class="sheet">
<h1 class="title g">御　見　積　条　件</h1>
${projectLine(d, true)}
<ol class="cond">${items}</ol>
</section>`;
}

/** 原価計算（報国⇔GT 原価）。社内用。1列＝1回の取決め、右端が合計 */
function costSheet(d: ReportData) {
  const cols = d.input.costSheet ?? [];
  const res = calcCostSheet(cols);
  const val = (v: CostSheetValues, r: CostSheetRowDef) => {
    const x = v[r.value!];
    if (x === null) return '—';
    return esc(r.digits ? qty(x, r.digits) : yen(Math.round(x)));
  };
  const inputText = (i: number, r: CostSheetRowDef) => {
    const c = cols[i];
    if (r.input === 'agreedDate') return esc(c.agreedDate ? wareki(c.agreedDate) : '');
    if (r.input === 'note') return esc(c.note ?? '');
    const x = c[r.input!] as number | null;
    return esc(x === null ? '' : r.digits ? qty(x, r.digits) : yen(x));
  };
  const n = cols.length;
  const body = COST_SHEET_ROWS.map((r) => {
    const sec = r.section ? `<tr class="sec"><th colspan="${n + 3}">${esc(r.section)}</th></tr>` : '';
    const cells = cols
      .map((_, i) => `<td class="${r.input === 'agreedDate' ? 'c' : r.input === 'note' ? 'note' : 'r'}">${r.input ? inputText(i, r) : val(res.columns[i], r)}</td>`)
      .join('');
    const total = r.value ? val(res.total, r) : 'ー';
    return `${sec}<tr class="${r.strong ? 'em' : ''}"><th>${esc(r.label)}</th><td class="c">${esc(r.unit ?? '')}</td>${cells}<td class="r tot">${total}</td></tr>`;
  }).join('');
  const head = cols.map((_, i) => `<th>${i + 1}</th>`).join('');
  return `<section class="sheet">
<h1 class="title g">原　価　計　算<span style="letter-spacing:0;font-size:12pt">（グランドテック用）</span></h1>
${projectLine(d, true)}
${n ? `<table class="cs"><thead><tr><th>項目</th><th>単位</th>${head}<th>合計</th></tr></thead><tbody>${body}</tbody></table>` : '<p>原価計算の入力がありません。</p>'}
</section>`;
}

/** 数量算定表（画面②と同じ項目。径が空の行は省く） */
function quantitySheet(d: ReportData) {
  const q = d.result.quantity;
  const p = d.input.params;
  const ratio = (v: number) => `${qty(v * 100, 2)}％`;
  const num = (v: number | null | undefined, digits = 2) => esc(qty(v, digits));
  const body = d.input.rows
    .map((r, i) => ({ r, rr: q.rows[i], no: i + 1 }))
    .filter((x) => x.rr?.active)
    .map(
      ({ r, rr, no }) => `<tr>
<td class="c">${no}</td><td>${esc(r.location)}</td><td class="r">${esc(r.diameterMm)}</td><td class="r">${num(r.piles, 0)}</td>
<td class="r">${num(r.drillLenM, 3)}</td><td class="r">${num(r.improveLenM, 3)}</td><td class="r">${rr.emptyLen1 !== 0 ? num(rr.emptyLen1, 3) : ''}</td>
<td class="r">${num(rr.drillTotal, 3)}</td><td class="r">${num(rr.improveTotal, 3)}</td><td class="r">${rr.emptyTotal !== 0 ? num(rr.emptyTotal, 3) : ''}</td>
<td class="r">${num(r.additiveKgM3, 0)}</td>
<td class="r">${num(rr.soilVolume, 3)}</td><td class="r">${num(rr.cementPerPileKg, 1)}</td><td class="r">${num(rr.cementTotalKg, 1)}</td>
<td>${esc(r.note)}</td>
</tr>`,
    )
    .join('');
  const kv = (rows: [string, string][]) => rows.map(([k, v]) => `<tr><th>${esc(k)}</th><td class="r">${esc(v)}</td></tr>`).join('');
  const byDia = q.byDiameter
    .map((x) => `<tr><td class="r">${x.diameterMm}</td><td class="r">${num(x.piles, 0)}</td><td class="r">${num(x.drillTotal, 3)}</td><td class="r">${num(x.improveTotal, 3)}</td></tr>`)
    .join('');
  const dense = q.rows.filter((x) => x?.active).length > 13;
  return `<section class="sheet${dense ? ' dense' : ''}">
<h1 class="title g">数　量　算　定　表</h1>
${projectLine(d, true)}
<table class="detail qty">
<thead><tr><th>No</th><th>施工箇所</th><th>改良径<br>φ</th><th>本数</th><th>削孔長<br>(m/本)</th><th>改良長<br>(m/本)</th><th>空堀長<br>(m/本)</th>
<th>削孔長<br>(総m)</th><th>改良長<br>(総m)</th><th>空堀長<br>(総m)</th><th>添加量<br>kg/m³</th><th>改良土量<br>m³</th><th>固化材<br>(kg/本)</th><th>固化材総量<br>(kg)</th><th>備考</th></tr></thead>
<tbody>${body}
<tr class="total"><td class="c" colspan="11">計</td><td class="r">${num(q.soilVolumeTotal, 3)}</td><td></td><td class="r">${num(q.cementKgTotal, 1)}</td><td></td></tr>
</tbody></table>
<div class="qsum">
<table class="detail"><thead><tr><th colspan="2">集計条件</th></tr></thead><tbody>${kv([
    ['残土率（想定）', ratio(p.soilRatio)],
    ['固化材ロス率', ratio(p.lossRatio)],
    ['W/C（水セメント比）', ratio(p.wcRatio)],
    ['改良日数', `${qty(p.improveDays, 2)} 日`],
    ['組立＋キャリブレーション', `${qty(p.setupDays, 2)} 日`],
    ['試験杭', `${qty(p.testPileDays, 2)} 日`],
    ['撤収作業', `${qty(p.removalDays, 2)} 日`],
  ])}</tbody></table>
<table class="detail"><thead><tr><th colspan="2">集計結果</th></tr></thead><tbody>${kv([
    ['改良土総量', `${qty(q.soilVolumeTotal, 2)} m³`],
    ['予想残土総量', `${qty(q.residualSoil, 2)} m³`],
    ['使用固化材量(ロスなし)', `${qty(q.cementKgTotal, 1)} kg`],
    ['使用固化材量(ロス込み)', `${yen(q.cementTon)} t`],
    ['使用水量', `${qty(q.waterTotal, 1)} m³`],
    ['1日当たり使用水量', q.waterPerDay === null ? '—' : `${qty(q.waterPerDay, 1)} m³`],
    ['施工日数', `${qty(q.workDays, 2)} 日`],
  ])}</tbody></table>
<table class="detail"><thead><tr><th>φ</th><th>本数</th><th>削孔長(総m)</th><th>改良長(総m)</th></tr></thead><tbody>${byDia}</tbody></table>
</div>
</section>`;
}

/** PDF出力で選んだ NET の行だけを載せる（どちらも無ければ表ごと省く） */
function netRows(d: ReportData, rows: ['gt' | 'endo', string, string][]) {
  const net = d.net ?? { gt: true, endo: true };
  const shown = rows.filter(([k]) => net[k]).map(([, label, v]) => [label, v] as [string, string]);
  return shown.length ? netTable(shown) : '';
}

export function renderSheet(kind: ReportKind, d: ReportData): string {
  const { input: i, result: r } = d;
  const p = i.params;
  switch (kind) {
    case 'A':
      return cover(d, i.basic.costAddressee, r.cost.total, 'GT', true, '', { titleSuffix: '(NET)', amountLabel: '御見積NET金額', persons: ['cost'] });
    case 'B':
      return detail(d, r.cost.lines, r.cost.total, false, true, '(NET)');
    case 'C':
      return cover(
        d,
        i.basic.customerName,
        r.submit.listPrice,
        'GT',
        true,
        '',
        {
          // NET は「(消費税は含まれておりません)」の下に載せる
          afterTax: netRows(d, [
            ['endo', 'NET(税抜)', yenMark(r.profit.endoNet)],
            ['gt', '原価(税抜)', yenMark(r.cost.total)],
          ]),
          persons: ['cost'],
        },
      );
    case 'D':
      // 元Excelと同じく NET 行（84〜85行）を表示する（決定事項）
      return cover(
        d,
        i.basic.customerName,
        r.submit.listPrice,
        'ENDO',
        false,
        '',
        {
          afterTax: netRows(d, [
            ['endo', 'NET(税抜)', yenMark(r.profit.endoNet)],
            ['gt', '原価(税抜)', yenMark(r.cost.total)],
          ]),
          persons: ['submit', 'cost'],
        },
      );
    case 'E':
      return detail(d, r.submit.lines, r.submit.total, true, true);
    case 'F':
      return quantitySheet(d);
    case 'G':
      return conditions(d);
    case 'H':
      return costSheet(d);
    case 'I':
      return manualCover(d);
    case 'J':
      return manualDetail(d);
  }
}

/**
 * 内訳明細書のセルが列幅からはみ出す場合、そのセルだけ文字を縮めて1行に収める（最小 6.5pt）。
 * プレビューはフォント読み込み後に自動で、PDF は pdf.ts が印刷前に window.__fitCells() を呼ぶ。
 */
const FIT_SCRIPT = `
window.__fitCells = function () {
  document.querySelectorAll('table.detail.lines td').forEach(function (td) {
    td.style.fontSize = '';
    var size = parseFloat(getComputedStyle(td).fontSize);
    var min = 6.5 * 96 / 72;
    while (td.scrollWidth > td.clientWidth + 0.5 && size > min) {
      size = Math.max(min, size - 0.25);
      td.style.fontSize = size + 'px';
    }
  });
};
document.fonts.ready.then(window.__fitCells);
`;

export function renderReport(kinds: ReportKind[], d: ReportData, opts: { screen?: boolean } = {}): string {
  const ordered = kindsOf(d.input.format).filter((k) => kinds.includes(k));
  return `<!DOCTYPE html><html lang="ja"><head><meta charset="utf-8">
<title>${esc(d.estimateNo)}</title><style>${CSS}</style></head>
<body class="${opts.screen ? 'screen' : ''}">${ordered.map((k) => renderSheet(k, d)).join('\n')}
<script>${FIT_SCRIPT}</script></body></html>`;
}

export function parseKinds(s: string | null): ReportKind[] {
  const ks = (s ?? '')
    .split(',')
    .map((x) => x.trim().toUpperCase())
    .filter((x): x is ReportKind => x in REPORT_NAMES);
  return [...new Set(ks)];
}
