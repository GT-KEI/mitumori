// EXCEL出力：帳票 A〜J を1つずつシートにした .xlsx を作る（PDF の帳票と同じ内容。値と書式のみで計算式は入れない）
import ExcelJS from 'exceljs';
import { COST_SHEET_ROWS, calcCostSheet } from '../calc/costSheet';
import { MANUAL_PAGE_LINES, manualPages } from '../calc/manual';
import type { EstimateLine } from '../calc/types';
import { circled, wareki } from '../format';
import { GENKA_LABEL, ISSUERS, REPORT_NAMES, company, genkaTotal, kindsOf, manualSummaryName, method1Name, methodName, pageText, type ReportData, type ReportKind } from './templates';

type Ws = ExcelJS.Worksheet;
type Wb = ExcelJS.Workbook;

const MINCHO = 'ＭＳ 明朝';
const GOTHIC = 'ＭＳ ゴシック';
const YEN = '#,##0;-#,##0';
const YEN_MARK = '"¥"#,##0"-"';
const thin: ExcelJS.Border = { style: 'thin', color: { argb: 'FF000000' } };
const box: Partial<ExcelJS.Borders> = { top: thin, left: thin, bottom: thin, right: thin };

/** 小数 digits 桁まで・末尾の0と小数点を出さない表示形式（値ごとに桁数を決める。"#,##0.##" だと整数が「20.」になるため） */
function numFmt(digits: number, v?: number | null): string {
  if (!digits || v === null || v === undefined || typeof v !== 'number') return '#,##0';
  const s = v.toFixed(digits).replace(/0+$/, '');
  const dec = s.length - s.indexOf('.') - 1;
  return dec > 0 ? `#,##0.${'0'.repeat(dec)}` : '#,##0';
}
/** 率（0.2 → 20%）。小数2桁まで */
const pctFmt = (v: number) => {
  const f = numFmt(2, Math.round(v * 10000) / 100);
  return f.replace('#,##0', '0') + '%';
};

// ---- 画像の位置（exceljs の列・行の小数指定は実際の幅とずれるので、px から EMU を計算して置く） ----
const EMU = 9525; // 1px
const colPx = (ws: Ws, c: number) => Math.round((ws.getColumn(c).width ?? 8.43) * 7 + 5);
const rowPx = (ws: Ws, r: number) => Math.round(((ws.getRow(r).height ?? 18) * 96) / 72);
/** シート左上からの px 位置に画像を置く */
function placeImage(ws: Ws, id: number, x: number, y: number, w: number, h: number) {
  let c = 1;
  while (x >= colPx(ws, c)) x -= colPx(ws, c++);
  let r = 1;
  while (y >= rowPx(ws, r)) y -= rowPx(ws, r++);
  ws.addImage(id, {
    tl: { nativeCol: c - 1, nativeColOff: Math.round(x * EMU), nativeRow: r - 1, nativeRowOff: Math.round(y * EMU) } as unknown as ExcelJS.Anchor,
    ext: { width: w, height: h },
    editAs: 'oneCell',
  });
}
const xOf = (ws: Ws, col: number) => Array.from({ length: col - 1 }, (_, i) => colPx(ws, i + 1)).reduce((a, b) => a + b, 0);
const yOf = (ws: Ws, row: number) => Array.from({ length: row - 1 }, (_, i) => rowPx(ws, i + 1)).reduce((a, b) => a + b, 0);

/**
 * A4横の印刷範囲（左右余白 18mm を除いた幅 261mm ≒ 987px）。Excel の「1ページの幅に合わせる」は縮小しかしないため、
 * 列幅の合計をこれより少し広い STRETCH_PX にそろえ、印刷時に用紙の幅いっぱい（PDF と同じ見え方）に縮めさせる。
 */
const STRETCH_PX = 1100;

/**
 * stretch：列幅を広げて用紙幅にそろえる。'filler'：列幅はそのままにして、右端に空の列を足して用紙幅にそろえる
 * （表は左寄せ・タイトルは用紙の中央になる）
 */
function setupSheet(ws: Ws, widths: number[], stretch: boolean | 'filler' = true) {
  const px = widths.reduce((a, w) => a + w * 7 + 5, 0);
  if (stretch === 'filler' && px < STRETCH_PX) widths = [...widths, (STRETCH_PX - px - 5) / 7];
  const k = stretch === true ? (STRETCH_PX - widths.length * 5) / (px - widths.length * 5) : 1;
  ws.columns = widths.map((width) => ({ width: Math.round(width * k * 100) / 100 }));
  ws.pageSetup = {
    paperSize: 9, // A4
    orientation: 'landscape',
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    horizontalCentered: false,
    margins: { left: 0.71, right: 0.71, top: 0.75, bottom: 0.75, header: 0.3, footer: 0.3 },
  };
  ws.properties.defaultRowHeight = 18;
}

/** 全角で何文字分の幅か（半角は0.5文字） */
const zenWidth = (s: string) => [...s].reduce((n, c) => n + (c.charCodeAt(0) < 0x100 ? 0.5 : 1), 0);

function put(ws: Ws, addr: string, value: ExcelJS.CellValue, style: Partial<ExcelJS.Style> = {}) {
  const c = ws.getCell(addr);
  c.value = value;
  c.font = { name: MINCHO, size: 10.5, ...(style.font ?? {}) };
  if (style.alignment) c.alignment = style.alignment;
  if (style.numFmt) c.numFmt = style.numFmt;
  if (style.border) c.border = style.border;
  if (style.fill) c.fill = style.fill;
  return c;
}

function title(ws: Ws, range: string, text: string) {
  ws.mergeCells(range);
  const addr = range.split(':')[0];
  put(ws, addr, text, { font: { name: GOTHIC, size: 20, bold: true }, alignment: { horizontal: 'center', vertical: 'middle' } });
  ws.getRow(Number(ws.getCell(addr).row)).height = 36;
}

/** data URI（PNG・JPEG）をブックに登録。SVG（社名から作る角印）は Excel に入れられないので省く */
function imageId(wb: Wb, uri: string | undefined): number | null {
  const m = /^data:image\/(png|jpeg|jpg);base64,(.+)$/.exec(uri ?? '');
  if (!m) return null;
  return wb.addImage({ base64: m[2], extension: m[1] === 'png' ? 'png' : 'jpeg' });
}

const projectText = (d: ReportData, withMethod: boolean) =>
  `工事名：${d.input.basic.projectName}${withMethod && methodName(d) ? `　　工法：${methodName(d)}` : ''}`;

// ---- 表紙（A・C・D） ----

type PersonRole = 'cost' | 'submit';
const PERSON_CAPTION: Record<PersonRole, string> = { cost: '現場担当', submit: '営業担当' };

interface CoverOpts {
  addressee: string;
  amount: number;
  amountLabel?: string;
  titleSuffix?: string;
  issuerCode: string;
  withBranch: boolean;
  net?: [string, number][];
  persons: PersonRole[];
  /** 工事名などの表の下に続けて置く表（開始行を受け取り、次の空き行を返す） */
  bottom?: (row: number) => number;
}

function cover(wb: Wb, ws: Ws, d: ReportData, o: CoverOpts) {
  // A〜F：左の列、G：間、H〜L：発行元
  setupSheet(ws, [12, 10, 10, 10, 10, 10, 8, 11, 11, 11, 11, 11]);
  put(ws, 'L1', wareki(d.input.basic.submitDate), { alignment: { horizontal: 'right' } });
  title(ws, 'A2:L2', `御　見　積　書${o.titleSuffix ?? ''}`);

  ws.mergeCells('A4:F4');
  put(ws, 'A4', `　${o.addressee}  御中　`, { font: { size: 15, underline: true } });
  ws.getRow(4).height = 26;
  put(ws, 'A6', '下記の通り御見積申し上げます。');
  put(ws, 'A8', o.amountLabel ?? '御見積金額', { font: { size: 12 }, alignment: { vertical: 'bottom' } });
  ws.mergeCells('C8:F8');
  put(ws, 'C8', o.amount, { font: { name: GOTHIC, size: 26, bold: true }, numFmt: YEN_MARK, alignment: { horizontal: 'left', vertical: 'bottom' } });
  ws.getRow(8).height = 40;
  for (const col of ['A', 'B', 'C', 'D', 'E', 'F']) ws.getCell(`${col}8`).border = { bottom: { style: 'medium' } };
  put(ws, 'A9', '(消費税は含まれておりません)', { font: { size: 9.5 } });

  let r = 11;
  for (const [label, v] of o.net ?? []) {
    put(ws, `A${r}`, label, { font: { size: 13 } });
    // 手入力用の「当社NET(税抜)」は A 列に収まらないので、名称を A・B、金額を C・D に置く
    const [from, to] = d.input.format === 'manual' ? ['C', 'D'] : ['B', 'C'];
    ws.mergeCells(`${from}${r}:${to}${r}`);
    put(ws, `${from}${r}`, v, { font: { size: 13 }, numFmt: YEN_MARK, alignment: { horizontal: 'right' } });
    r++;
  }
  if (o.net?.length) r++;
  // 手入力用は【工事仕様】の表に工法が出るので付けない
  if (d.input.format !== 'manual') {
    put(ws, `A${r++}`, method1Name(d));
    put(ws, `A${r}`, methodName(d));
  }
  const leftEnd = r;

  // 発行元（H列から）。TEL は H、FAX は J に置き、担当者印欄は FAX の列（J）からそろえる
  let y = 4;
  const c = company(d.master, o.issuerCode);
  put(ws, `H${y}`, c.name, { font: { name: GOTHIC, size: 13, bold: true } });
  const nameRow = y;
  y++;
  for (const line of c.address.split(/\r?\n/)) put(ws, `H${y++}`, line);
  const telFax = (tel: string, fax: string) => {
    put(ws, `H${y}`, `TEL ${tel}`);
    put(ws, `J${y}`, `FAX ${fax}`);
    y++;
  };
  telFax(c.tel, c.fax);
  if (o.withBranch) {
    const b = company(d.master, 'GT_YAMAGATA');
    y++;
    put(ws, `H${y++}`, b.name);
    for (const line of b.address.split(/\r?\n/)) put(ws, `H${y++}`, line);
    telFax(b.tel, b.fax);
  }
  // 担当者印欄：見出し＋四角い枠（4行分を結合）。行の高さは変えない（左の列の行と共用のため）
  const personImages: [number, number, number][] = []; // [画像, 列, 枠の先頭行]
  if (o.persons.length) {
    y = Math.max(y + 1, 11); // 金額の行（8行目）と重ならないように
    const cols = ['J', 'K', 'L'];
    o.persons.forEach((role, i) => {
      const col = cols[i];
      put(ws, `${col}${y}`, PERSON_CAPTION[role], { font: { size: 8 }, alignment: { horizontal: 'center' }, border: box });
      ws.mergeCells(`${col}${y + 1}:${col}${y + 4}`);
      for (let k = 1; k <= 4; k++) ws.getCell(`${col}${y + k}`).border = box;
      const src = d.personStamps?.[role];
      const id = src ? imageId(wb, src) : null;
      if (id !== null) personImages.push([id, 10 + i, y + 1]);
    });
    y += 5;
  }

  // 工事名などの表（下線は右端まで）
  let s = Math.max(leftEnd, y) + 2;
  const b = d.input.basic;
  for (const [k, v] of [
    ['工 事 名', b.projectName],
    ['工事場所', b.projectSite],
    ['支払条件', b.paymentTerms],
    ['見積有効期限', b.validity],
  ]) {
    put(ws, `A${s}`, k);
    ws.mergeCells(`B${s}:L${s}`);
    put(ws, `B${s}`, v);
    for (let ci = 1; ci <= 12; ci++) ws.getRow(s).getCell(ci).border = { bottom: thin };
    ws.getRow(s).height = 22;
    s++;
  }

  if (o.bottom) s = o.bottom(s + 1);

  // 画像は行の高さが決まってから置く（高さ未指定の行は 18pt にそろえる）
  for (let r = 1; r < s; r++) if (!ws.getRow(r).height) ws.getRow(r).height = 18;
  // 社印：社名の最後の1文字に重ねる（24mm。上下は社名の中央）。登録画像があるときだけ
  if (d.stamps) {
    const id = imageId(wb, d.stamps[o.issuerCode]);
    if (id !== null) {
      const textW = [...c.name].length * ((13 * 96) / 72);
      const x = xOf(ws, 8) + textW - 10; // Excel の画像は透けないので、最後の1文字に半分ほど重なる位置にする
      const yc = yOf(ws, nameRow) + rowPx(ws, nameRow) / 2;
      placeImage(ws, id, x, Math.max(0, yc - 60), 90, 90); // 住所に重なりすぎないよう少し上げる
    }
  }
  // 担当者印：枠の中央に 15.2mm
  for (const [id, col, row] of personImages) {
    const bw = colPx(ws, col);
    const bh = [0, 1, 2, 3].reduce((a, k) => a + rowPx(ws, row + k), 0);
    placeImage(ws, id, xOf(ws, col) + (bw - 57) / 2, yOf(ws, row) + (bh - 57) / 2, 57, 57);
  }
}

// ---- 内訳明細書（B・E） ----

function detail(ws: Ws, d: ReportData, lines: EstimateLine[], total: number, showNo: boolean, titleSuffix = '') {
  setupSheet(ws, [26, 38, 7, 10, 14, 16, 16]);
  if (showNo) put(ws, 'G1', '№１', { alignment: { horizontal: 'right' } });
  title(ws, 'A2:G2', `内　訳　明　細　書${titleSuffix}`);
  put(ws, 'A3', projectText(d, true));
  const head = ['名　称', '仕　様', '単位', '数　量', '単　価', '金　額', '備　考'];
  head.forEach((h, i) =>
    put(ws, `${String.fromCharCode(65 + i)}5`, h, { alignment: { horizontal: 'center' }, border: box, fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEEEEEE' } } }),
  );
  let r = 6;
  for (const l of lines.filter((x) => x.qty !== 0)) {
    put(ws, `A${r}`, l.name, { border: box });
    put(ws, `B${r}`, l.spec, { border: box });
    put(ws, `C${r}`, l.unit, { border: box, alignment: { horizontal: 'center' } });
    put(ws, `D${r}`, l.qty, { border: box, numFmt: numFmt(2, l.qty) });
    put(ws, `E${r}`, l.unitPrice, { border: box, numFmt: numFmt(2, l.unitPrice) });
    put(ws, `F${r}`, l.amount, { border: box, numFmt: YEN });
    put(ws, `G${r}`, l.remark, { border: box });
    r++;
  }
  ws.mergeCells(`A${r}:E${r}`);
  put(ws, `A${r}`, '合　　計', { border: box, alignment: { horizontal: 'center' }, font: { bold: true } });
  put(ws, `F${r}`, total, { border: box, numFmt: YEN, font: { name: GOTHIC, bold: true } });
  put(ws, `G${r}`, '', { border: box });
}

// ---- 手入力用（I・J） ----

const headStyle: Partial<ExcelJS.Style> = { alignment: { horizontal: 'center' }, border: box, fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEEEEEE' } } };

/** 表紙の下の工事仕様の表（列は表紙の A〜L に合わせて結合する） */
function manualSummary(ws: Ws, d: ReportData, start: number): number {
  ws.pageSetup.fitToHeight = 1; // 工法の名称が長くても表紙は1ページに収める
  const m = d.result.manual!;
  let r = start;
  put(ws, `A${r++}`, '【工事仕様】');
  const spans = [['A', 'D'], ['E', 'E'], ['F', 'F'], ['G', 'H'], ['I', 'J'], ['K', 'L']];
  const row = (vals: ExcelJS.CellValue[], style: (i: number) => Partial<ExcelJS.Style>) => {
    spans.forEach(([a, b], i) => {
      if (a !== b) ws.mergeCells(`${a}${r}:${b}${r}`);
      put(ws, `${a}${r}`, vals[i], { ...style(i), border: box });
      ws.getCell(`${b}${r}`).border = box;
    });
    r++;
  };
  const cell = (i: number): Partial<ExcelJS.Style> =>
    i === 2 ? { alignment: { horizontal: 'center' } } : i === 1 || i === 4 ? { numFmt: YEN } : i === 0 ? { alignment: { shrinkToFit: true } } : {};
  row(['名称・規格', '数　量', '単位', '単　価', '金　額', '備　考'], () => headStyle);
  // 工法説明1・2 は改行して1つのセルに入れる（A〜D 列の幅は全角で約28文字。長い名称は折り返す）
  const names = manualSummaryName(d);
  ws.getRow(r).height = 16 * names.reduce((n, s) => n + Math.max(1, Math.ceil(zenWidth(s) / 28)), 0) + 2;
  row([names.join('\n'), 1, '式', null, m.detailTotal, '別紙内訳明細書参照'], (i) => ({ ...cell(i), alignment: { ...(i === 0 ? { wrapText: true } : cell(i).alignment), vertical: 'middle' } }));
  if (m.discount) row(['値引き', null, null, null, m.discount, null], cell);
  row(['合　　計', null, null, null, m.total, null], (i) => ({ ...cell(i), font: { bold: true }, ...(i === 0 ? { alignment: { horizontal: 'center' } } : {}) }));
  return r;
}

/**
 * 1ページ15行（manualPages）。ページごとにタイトル・工事名（右端にページ数）・見出しを置いて改ページし、
 * 合計の行は最後のページの15行の下に付ける
 */
function manualDetail(ws: Ws, d: ReportData) {
  const m = d.result.manual!;
  setupSheet(ws, [26, 38, 7, 10, 14, 16, 16]);
  // 「幅に合わせる」だと改ページの指定が効かないので、用紙幅になる倍率を直接指定する
  ws.pageSetup.fitToPage = false;
  ws.pageSetup.scale = 88;
  const fit = { shrinkToFit: true };
  let r = 1;
  manualPages(d.input.manual).forEach((lines, k, pages) => {
    const last = k === pages.length - 1;
    title(ws, `A${r + 1}:G${r + 1}`, '内　訳　明　細　書');
    put(ws, `A${r + 2}`, projectText(d, true));
    const page = pageText(k, pages.length);
    if (page) put(ws, `G${r + 2}`, page, { alignment: { horizontal: 'right' } });
    r += 4;
    const head = r;
    ['名　称', '仕　様', '単位', '数　量', '単　価', '金　額', '備　考'].forEach((h, i) => put(ws, `${String.fromCharCode(65 + i)}${r}`, h, headStyle));
    r++;
    lines.forEach((l, i) => {
      const isItem = l.kind === 'item';
      const font = l.kind === 'subtotal' || l.kind === 'running' ? { bold: true } : {};
      if (!isItem) ws.mergeCells(`A${r}:B${r}`);
      put(ws, `A${r}`, isItem || !l.spec ? l.name : `${l.name}　${l.spec}`, { border: box, font, alignment: fit });
      if (isItem) put(ws, `B${r}`, l.spec, { border: box, alignment: fit });
      else ws.getCell(`B${r}`).border = box;
      put(ws, `C${r}`, isItem ? l.unit : null, { border: box, alignment: { horizontal: 'center' } });
      put(ws, `D${r}`, isItem ? l.qty : null, { border: box, numFmt: numFmt(3, l.qty) });
      put(ws, `E${r}`, isItem ? l.unitPrice : null, { border: box, numFmt: YEN });
      put(ws, `F${r}`, m.lines[k * MANUAL_PAGE_LINES + i]?.amount ?? null, { border: box, numFmt: YEN, font });
      put(ws, `G${r}`, l.remark, { border: box, alignment: fit });
      r++;
    });
    if (last) {
      ws.mergeCells(`A${r}:E${r}`);
      put(ws, `A${r}`, '合　　計', { border: box, alignment: { horizontal: 'center' }, font: { bold: true } });
      put(ws, `F${r}`, m.detailTotal, { border: box, numFmt: YEN, font: { name: GOTHIC, bold: true } });
      put(ws, `G${r}`, '', { border: box });
      r++;
    } else {
      ws.getRow(r - 1).addPageBreak();
    }
    // 見出し行から下は、同じ高さ・上下中央にそろえる
    for (let y = head; y < r; y++) {
      ws.getRow(y).height = 24;
      ws.getRow(y).eachCell((c) => void (c.alignment = { ...c.alignment, vertical: 'middle' }));
    }
  });
}

// ---- 数量算定表（F） ----

function quantitySheet(ws: Ws, d: ReportData) {
  setupSheet(ws, [5, 16, 8, 7, 10, 10, 10, 11, 11, 11, 9, 11, 11, 13, 16]);
  title(ws, 'A2:O2', '数　量　算　定　表');
  put(ws, 'A3', projectText(d, true));
  const head = ['No', '施工箇所', '改良径φ', '本数', '削孔長(m/本)', '改良長(m/本)', '空堀長(m/本)', '削孔長(総m)', '改良長(総m)', '空堀長(総m)', '添加量kg/m³', '改良土量m³', '固化材(kg/本)', '固化材総量(kg)', '備考'];
  const hs: Partial<ExcelJS.Style> = { border: box, alignment: { horizontal: 'center', vertical: 'middle', wrapText: true }, font: { size: 9 }, fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEEEEEE' } } };
  head.forEach((h, i) => put(ws, `${String.fromCharCode(65 + i)}5`, h, hs));
  ws.getRow(5).height = 30;
  const q = d.result.quantity;
  let r = 6;
  d.input.rows.forEach((row, i) => {
    const rr = q.rows[i];
    if (!rr?.active) return;
    const vals: [ExcelJS.CellValue, string?][] = [
      [i + 1],
      [row.location],
      [row.diameterMm, '0'],
      [row.piles, '#,##0'],
      [row.drillLenM, '#,##0.000'],
      [row.improveLenM, '#,##0.000'],
      [rr.emptyLen1 || null, '#,##0.000'],
      [rr.drillTotal, '#,##0.000'],
      [rr.improveTotal, '#,##0.000'],
      [rr.emptyTotal || null, '#,##0.000'],
      [row.additiveKgM3, '#,##0'],
      [rr.soilVolume, '#,##0.000'],
      [rr.cementPerPileKg, '#,##0.0'],
      [rr.cementTotalKg, '#,##0.0'],
      [row.note],
    ];
    vals.forEach(([v, f], ci) => {
      const digits = f && f.includes('.') ? f.split('.')[1].length : 0;
      const fmt = typeof v === 'number' && digits ? numFmt(digits, v) : f;
      put(ws, `${String.fromCharCode(65 + ci)}${r}`, v, { border: box, numFmt: fmt, alignment: ci === 0 ? { horizontal: 'center' } : undefined });
    });
    r++;
  });
  ws.mergeCells(`A${r}:K${r}`);
  put(ws, `A${r}`, '計', { border: box, alignment: { horizontal: 'center' }, font: { bold: true } });
  put(ws, `L${r}`, q.soilVolumeTotal, { border: box, numFmt: numFmt(3, q.soilVolumeTotal) });
  put(ws, `M${r}`, null, { border: box });
  put(ws, `N${r}`, q.cementKgTotal, { border: box, numFmt: numFmt(1, q.cementKgTotal) });
  put(ws, `O${r}`, null, { border: box });

  const p = d.input.params;
  const kv = (col: string, colV: string, start: number, head: string, rows: [string, number | null, string][]) => {
    ws.mergeCells(`${col}${start}:${colV}${start}`);
    put(ws, `${col}${start}`, head, hs);
    rows.forEach(([k, v, f], i) => {
      const mid = String.fromCharCode(colV.charCodeAt(0) - 1);
      ws.mergeCells(`${col}${start + 1 + i}:${mid}${start + 1 + i}`);
      put(ws, `${col}${start + 1 + i}`, k, { border: box, font: { size: 9 }, alignment: { shrinkToFit: true } });
      ws.getCell(`${mid}${start + 1 + i}`).border = box;
      const fmt = v === null ? undefined : f === '%' ? pctFmt(v) : numFmt(Number(f), v);
      put(ws, `${colV}${start + 1 + i}`, v === null ? '—' : v, { border: box, numFmt: fmt, alignment: { horizontal: 'right' } });
    });
  };
  const s = r + 2;
  kv('B', 'D', s, '集計条件', [
    ['残土率（想定）', p.soilRatio, '%'],
    ['固化材ロス率', p.lossRatio, '%'],
    ['W/C（水セメント比）', p.wcRatio, '%'],
    ['改良日数（日）', p.improveDays, '2'],
    ['組立＋キャリブレーション（日）', p.setupDays, '2'],
    ['試験杭（日）', p.testPileDays, '2'],
    ['撤収作業（日）', p.removalDays, '2'],
  ]);
  kv('F', 'H', s, '集計結果', [
    ['改良土総量（m³）', q.soilVolumeTotal, '2'],
    ['予想残土総量（m³）', q.residualSoil, '2'],
    ['使用固化材量(ロスなし)（kg）', q.cementKgTotal, '1'],
    ['使用固化材量(ロス込み)（t）', q.cementTon, '0'],
    ['使用水量（m³）', q.waterTotal, '1'],
    ['1日当たり使用水量（m³）', q.waterPerDay, '1'],
    ['施工日数（日）', q.workDays, '2'],
  ]);
  ['φ', '本数', '削孔長(総m)', '改良長(総m)'].forEach((h, i) => put(ws, `${String.fromCharCode(74 + i)}${s}`, h, hs));
  q.byDiameter.forEach((x, i) => {
    put(ws, `J${s + 1 + i}`, x.diameterMm, { border: box });
    put(ws, `K${s + 1 + i}`, x.piles, { border: box, numFmt: '#,##0' });
    put(ws, `L${s + 1 + i}`, x.drillTotal, { border: box, numFmt: numFmt(3, x.drillTotal) });
    put(ws, `M${s + 1 + i}`, x.improveTotal, { border: box, numFmt: numFmt(3, x.improveTotal) });
  });
}

// ---- 見積条件（G） ----

function conditions(ws: Ws, d: ReportData) {
  setupSheet(ws, [5, 140]);
  title(ws, 'A2:B2', '御　見　積　条　件');
  put(ws, 'A3', projectText(d, true));
  let r = 5;
  d.input.conditions
    .filter((t) => t.trim())
    .forEach((t, i) => {
      put(ws, `A${r}`, circled(i + 1), { alignment: { vertical: 'top', horizontal: 'center' } });
      put(ws, `B${r}`, t, { alignment: { vertical: 'top', wrapText: true } });
      r++;
    });
}

// ---- 原価計算（H） ----

function costSheet(ws: Ws, d: ReportData) {
  const cols = d.input.costSheet ?? [];
  const n = cols.length;
  // 列が少ないときは広げない（PDF と同じく表の幅のまま左に置く）
  setupSheet(ws, [20, 7, ...cols.map(() => 15), 15], 'filler');
  const last = String.fromCharCode(65 + n + 2);
  title(ws, `A2:${String.fromCharCode(64 + ws.columns.length)}2`, '原　価　計　算（グランドテック用）');
  put(ws, 'A3', projectText(d, true));
  if (!n) {
    put(ws, 'A5', '原価計算の入力がありません。');
    return;
  }
  const res = calcCostSheet(cols);
  const colL = (i: number) => String.fromCharCode(65 + i);
  const head: Partial<ExcelJS.Style> = { border: box, alignment: { horizontal: 'center' }, fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEEEEEE' } }, font: { bold: true } };
  put(ws, 'A5', '項目', head);
  put(ws, 'B5', '単位', head);
  cols.forEach((_, i) => put(ws, `${colL(2 + i)}5`, i + 1, head));
  put(ws, `${colL(2 + n)}5`, '合計', head);
  let r = 6;
  for (const row of COST_SHEET_ROWS) {
    if (row.section) {
      ws.mergeCells(`A${r}:${last}${r}`);
      put(ws, `A${r}`, row.section, { ...head, alignment: { horizontal: 'left' } });
      r++;
    }
    const bold = row.strong ? { bold: true } : {};
    put(ws, `A${r}`, row.label, { border: box, font: bold });
    put(ws, `B${r}`, row.unit ?? '', { border: box, alignment: { horizontal: 'center' } });
    cols.forEach((c, i) => {
      const addr = `${colL(2 + i)}${r}`;
      if (row.input === 'agreedDate') put(ws, addr, c.agreedDate ? wareki(c.agreedDate) : '', { border: box, alignment: { horizontal: 'center' } });
      else if (row.input === 'note') put(ws, addr, c.note ?? '', { border: box, alignment: { wrapText: true, vertical: 'top' }, font: { size: 9 } });
      else if (row.input) put(ws, addr, c[row.input] as number | null, { border: box, numFmt: numFmt(row.digits ?? 0, c[row.input] as number | null) });
      else {
        const v = res.columns[i][row.value!];
        put(ws, addr, v === null ? '—' : row.digits ? v : Math.round(v), { border: box, numFmt: numFmt(row.digits ?? 0, v), font: bold, alignment: { horizontal: 'right' } });
      }
    });
    const t = row.value ? res.total[row.value] : undefined;
    put(ws, `${colL(2 + n)}${r}`, t === undefined ? 'ー' : t === null ? '—' : row.digits ? t : Math.round(t), {
      border: box,
      numFmt: numFmt(row.digits ?? 0, typeof t === 'number' ? t : null),
      font: bold,
      alignment: { horizontal: 'right' },
      fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF7F7F7' } },
    });
    r++;
  }
}

/** 選んだ帳票を出力順に1シートずつ作る */
export async function renderExcel(kinds: ReportKind[], d: ReportData): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = '山形営業所 見積管理';
  const { input: i, result: r } = d;
  const net = d.net ?? { gt: true, endo: true };
  const netRows: [string, number][] = [
    ...(net.endo ? [['NET(税抜)', r.profit.endoNet] as [string, number]] : []),
    ...(net.gt ? [['原価(税抜)', r.cost.total] as [string, number]] : []),
  ];
  for (const k of kindsOf(i.format).filter((x) => kinds.includes(x))) {
    // シート名は31文字まで・記号 []:*?/\ 不可
    const ws = wb.addWorksheet(`${k} ${REPORT_NAMES[k]}`.replace(/[[\]:*?/\\]/g, '').slice(0, 31));
    switch (k) {
      case 'A':
        cover(wb, ws, d, { addressee: i.basic.costAddressee, amount: r.cost.total, amountLabel: '御見積NET金額', titleSuffix: '(NET)', issuerCode: 'GT', withBranch: true, persons: ['cost'] });
        break;
      case 'B':
        detail(ws, d, r.cost.lines, r.cost.total, false, '(NET)');
        break;
      case 'C':
        cover(wb, ws, d, { addressee: i.basic.customerName, amount: r.submit.listPrice, issuerCode: 'GT', withBranch: true, net: netRows, persons: ['cost'] });
        break;
      case 'D':
        cover(wb, ws, d, { addressee: i.basic.customerName, amount: r.submit.listPrice, issuerCode: 'ENDO', withBranch: false, net: netRows, persons: ['submit', 'cost'] });
        break;
      case 'E':
        detail(ws, d, r.submit.lines, r.submit.total, true);
        break;
      case 'F':
        quantitySheet(ws, d);
        break;
      case 'G':
        conditions(ws, d);
        break;
      case 'H':
        costSheet(ws, d);
        break;
      case 'I': {
        const issuer = d.issuer ?? ISSUERS[0];
        cover(wb, ws, d, { addressee: i.basic.customerName, amount: r.submit.total, issuerCode: issuer.code, withBranch: issuer.withBranch, net: d.genka ? [[GENKA_LABEL, genkaTotal(d)]] : undefined, persons: ['submit', 'cost'], bottom: (row) => manualSummary(ws, d, row) });
        break;
      }
      case 'J':
        manualDetail(ws, d);
        break;
    }
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}
