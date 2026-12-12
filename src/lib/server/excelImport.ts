// 元Excel（ウルトラコラム工法見積書）の入力セルを読み、新規見積の入力値にする（要領書 4章のセル位置）
import ExcelJS from 'exceljs';
import { DEFAULT_PARAMS, EXCEL_ROWS, OPTIONS, emptyRow } from '../calc/defaults';
import { TEST_NAMES } from '../calc/master';
import type { EstimateInput, EstimateParams, QuantityRowInput } from '../calc/types';
import { HttpError } from './auth';
import { todayIso } from '../format';

type Ws = ExcelJS.Worksheet;

function raw(ws: Ws, addr: string): unknown {
  const v = ws.getCell(addr).value as unknown;
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    if ('result' in o) return o.result; // 数式セルは計算済みの値
    if ('richText' in o) return (o.richText as { text: string }[]).map((t) => t.text).join('');
    if ('text' in o) return o.text;
  }
  return v;
}
const text = (ws: Ws, a: string) => {
  const v = raw(ws, a);
  return v === null || v === undefined ? '' : String(v).trim();
};
const numOrNull = (ws: Ws, a: string): number | null => {
  const v = raw(ws, a);
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const numOr = (ws: Ws, a: string, d: number) => numOrNull(ws, a) ?? d;

function dateIso(ws: Ws, a: string): string {
  const v = raw(ws, a);
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'number') {
    // Excel シリアル値（1900年基準）
    const d = new Date(Math.round((v - 25569) * 86400 * 1000));
    return d.toISOString().slice(0, 10);
  }
  return todayIso();
}

function pick<T extends string>(value: string, options: readonly T[], fallback: T): T {
  const hit = options.find((o) => value.includes(o));
  return hit ?? fallback;
}
function pickTest<T extends string>(value: string, codes: readonly T[], fallback: T): T {
  // 名称の長いもの（頭部モールドコア）から先に照合する
  const sorted = [...codes].sort((a, b) => TEST_NAMES[b].length - TEST_NAMES[a].length);
  return sorted.find((c) => value.includes(TEST_NAMES[c])) ?? fallback;
}

export async function importExcel(buf: Buffer): Promise<EstimateInput> {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
  } catch {
    throw new HttpError(400, 'Excelファイルを読み込めませんでした（.xlsx形式のみ対応）');
  }
  const q = wb.getWorksheet('数量算定表');
  const e = wb.getWorksheet('見積');
  const c = wb.getWorksheet('見積条件');
  if (!q || !e) throw new HttpError(400, '「数量算定表」「見積」シートが見つかりません');

  const rows: QuantityRowInput[] = [];
  for (let r = 4; r < 4 + EXCEL_ROWS; r++) {
    const dia = numOrNull(q, `B${r}`);
    if (dia === null) continue;
    rows.push({
      location: text(q, `A${r}`),
      diameterMm: dia,
      piles: numOrNull(q, `C${r}`),
      drillLenM: numOrNull(q, `D${r}`),
      improveLenM: numOrNull(q, `F${r}`),
      additiveKgM3: numOrNull(q, `K${r}`),
      note: text(q, `N${r}`),
    });
  }
  if (!rows.length) rows.push(emptyRow());

  const d = DEFAULT_PARAMS;
  const params: EstimateParams = {
    soilRatio: numOr(q, 'J20', d.soilRatio),
    lossRatio: numOr(q, 'M20', d.lossRatio),
    wcRatio: numOr(q, 'I22', d.wcRatio),
    improveDays: numOr(q, 'M25', d.improveDays),
    setupDays: numOr(q, 'M26', d.setupDays),
    testPileDays: numOr(q, 'M27', d.testPileDays),
    removalDays: numOr(q, 'M28', d.removalDays),
    machineCode: pick(text(e, 'P23'), OPTIONS.machine, d.machineCode),
    bhCode: pick(text(e, 'R23'), OPTIONS.backhoe, d.bhCode),
    test1Code: pickTest(text(e, 'T23'), OPTIONS.test1, d.test1Code),
    test2Code: pickTest(text(e, 'V23'), OPTIONS.test2, d.test2Code),
    cementType: text(e, 'R34') || d.cementType,
    siloCount: numOr(e, 'V34', d.siloCount),
    transportCount: numOr(e, 'O36', d.transportCount),
    setupCount: numOr(e, 'O37', d.setupCount),
    bhCount: numOr(e, 'O39', d.bhCount),
    sampleCount: numOr(e, 'O41', d.sampleCount),
    sampleNote: text(e, 'Q41'),
    test1Count: numOr(e, 'O44', d.test1Count),
    test2Count: numOr(e, 'O45', d.test2Count),
    ucsCount: numOr(e, 'O46', d.ucsCount),
    resistCount: numOr(e, 'O48', d.resistCount),
    overheadRate: numOr(e, 'O51', d.overheadRate),
    gtNet: numOr(e, 'P53', d.gtNet),
    gtRate: numOr(e, 'P97', d.gtRate),
    endoRate: numOr(e, 'P99', d.endoRate),
    agreedRate: numOr(e, 'R103', d.agreedRate),
    cementSubmitPrice: numOr(e, 'N107', d.cementSubmitPrice),
  };

  // 見積条件：①〜の丸数字で始まるセルを上から順に拾い、番号は外す（Web版は自動採番）
  const conditions: string[] = [];
  c?.eachRow((row) => {
    row.eachCell((cell) => {
      const s = String(cell.text ?? '').trim();
      const m = /^[①-⑳㉑-㉟㊱-㊿]\s*(.*)$/s.exec(s);
      if (m && m[1].trim()) conditions.push(m[1].trim());
    });
  });

  return {
    basic: {
      status: '下書き',
      costAddressee: text(e, 'O3') || '株式会社遠藤ソイル',
      customerName: text(e, 'O4'),
      submitDate: dateIso(e, 'O6'),
      projectName: text(e, 'O8').slice(0, 100),
      projectSite: text(e, 'O9').slice(0, 100),
      paymentTerms: text(e, 'O10') || '従来通り',
      validity: text(e, 'O11') || '発行後60日',
    },
    rows,
    params,
    conditions,
    costSheet: [], // 元Excelに原価計算は無い
  };
}
