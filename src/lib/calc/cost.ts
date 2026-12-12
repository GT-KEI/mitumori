import { D, floor, lenText, sum, type Dec } from './decimal';
import { SUBMIT_TECH_RATIO_CODE, cementPriceCode, priceOf, testName, unitPriceOf } from './master';
import type { QuantityDec } from './quantity';
import type { EstimateParams, EstimateLine, MasterSnapshot, QuantityRowInput } from './types';

export interface LineDec {
  key: string;
  name: string;
  spec: string;
  unit: string;
  qty: Dec;
  unitPrice: Dec;
  remark: string;
}

export const amountOf = (l: LineDec) => l.unitPrice.mul(l.qty);

/** 提出見積で係数を掛ける明細行（施工費〜比抵抗測定費）以外のキー */
export const NON_DETAIL_KEYS = new Set(['TECH', 'OVERHEAD', 'ADJUST']);

export interface CostDec {
  workDays: Dec;
  detailLines: LineDec[]; // 施工費〜比抵抗測定費
  techLine: LineDec;
  subtotal: Dec;
  overhead: Dec;
  adjustment: Dec;
  total: Dec;
}

/** 6-3 原価見積（GT → 遠藤ソイル） */
export function calcCostDec(
  rows: QuantityRowInput[],
  p: EstimateParams,
  m: MasterSnapshot,
  q: QuantityDec,
  warnings: string[],
): CostDec {
  const price = (code: string): Dec => {
    const v = priceOf(m, code);
    if (v === undefined) warnings.push(`単価マスタに ${code} がありません`);
    return D(v ?? 0);
  };

  const workDays = floor(q.workDays.plus(D('0.9'))); // N23 = INT(M29 + 0.9)
  const machine = m.machines.find((x) => x.code === p.machineCode);
  if (!machine) warnings.push(`施工機マスタに ${p.machineCode} がありません`);
  const bh = m.backhoes.find((x) => x.code === p.bhCode);
  if (!bh) warnings.push(`バックホウマスタに ${p.bhCode} がありません`);

  const lines: LineDec[] = [];

  // 施工費：明細の全行（φ が空の行は出さない）
  let first = true;
  let totalPiles = D(0);
  let headTotal = D(0);
  q.rows.forEach((r, i) => {
    if (!r.active) return;
    const up = unitPriceOf(m, r.diameterMm);
    if (!up) warnings.push(`施工単価マスタに φ${r.diameterMm} がありません（${i + 1}行目）`);
    const unitPrice = floor(D(up?.improvePrice).mul(r.improve1).plus(D(up?.emptyPrice).mul(r.empty1)));
    lines.push({
      key: `WORK_${i + 1}`,
      name: first ? `施工費（${workDays.toString()}日間）` : '',
      spec: `Φ${r.diameterMm}㎜ ${lenText(r.improve1.plus(r.empty1))}m(${lenText(r.improve1)}m)`,
      unit: '本',
      qty: r.piles,
      unitPrice,
      remark: first ? p.machineCode : '', // 施工機名は1行目のみ
    });
    first = false;
    totalPiles = totalPiles.plus(r.piles);
    headTotal = headTotal.plus(r.piles.mul(D(up?.headPrice)));
  });

  lines.push({ key: 'HEAD', name: '改良天端処理費', spec: `${totalPiles.toString()}本`, unit: '式', qty: D(1), unitPrice: headTotal, remark: '' });

  // 固化材費の名称に出す添加量は先頭行（K4）の値
  const firstAdditive = rows[0]?.additiveKgM3 ?? 0;
  const lossPct = D(p.lossRatio).mul(100).toDecimalPlaces(2).toString();
  lines.push({
    key: 'CEMENT',
    name: `固化材費 ${firstAdditive}㎏/㎥`,
    spec: `${p.cementType}(${lossPct}％ロス含む)`,
    unit: 't',
    qty: q.cementTon,
    unitPrice: price(cementPriceCode(m, p.cementType)), // 固化材の種類ごとの単価
    remark: '',
  });
  lines.push({ key: 'SILO', name: 'セメントサイロ（30t）', spec: '', unit: '台', qty: D(p.siloCount), unitPrice: price('SILO'), remark: '' });
  lines.push({ key: 'TRANSPORT', name: '運搬費', spec: '機械搬出入', unit: '回', qty: D(p.transportCount), unitPrice: D(machine?.transportFee), remark: '' });
  lines.push({ key: 'ASSEMBLY', name: '組立・解体費', spec: '重機・プラント設置撤去工', unit: '回', qty: D(p.setupCount), unitPrice: D(machine?.assemblyFee), remark: '' });
  lines.push({ key: 'MACHINE', name: '機器損料費', spec: '', unit: '式', qty: D(1), unitPrice: workDays.mul(D(machine?.dailyRate)), remark: '' });
  lines.push({
    key: 'BH',
    name: 'バックホウ',
    spec: '運搬費含む',
    unit: '式',
    qty: D(p.bhCount),
    unitPrice: workDays.mul(D(bh?.dailyRate)).plus(D(bh?.transportFee)),
    remark: p.bhCode,
  });
  lines.push({ key: 'SAMPLE', name: '事前配合試験費', spec: '土質サンプル採取', unit: 'ヶ所', qty: D(p.sampleCount), unitPrice: price('SAMPLE'), remark: p.sampleNote });
  lines.push({ key: 'MIX', name: '（室内配合試験）', spec: '配合試験', unit: 'ヶ所', qty: D(p.sampleCount), unitPrice: price('MIX'), remark: '' });
  lines.push({ key: 'CR6', name: '六価クロム溶出試験（1検体）', spec: '', unit: 'セット', qty: D(p.sampleCount), unitPrice: price('CR6'), remark: '' });
  lines.push({ key: 'TEST1', name: '土質サンプル採取費', spec: testName(m, p.test1Code), unit: 'ヶ所', qty: D(p.test1Count), unitPrice: price(p.test1Code), remark: '' });
  lines.push({ key: 'TEST2', name: '土質サンプル採取費', spec: testName(m, p.test2Code), unit: 'ヶ所', qty: D(p.test2Count), unitPrice: price(p.test2Code), remark: '' });
  lines.push({ key: 'UCS', name: '強度試験費', spec: '一軸圧縮試験', unit: '検体', qty: D(p.ucsCount), unitPrice: price('UCS'), remark: '' });
  lines.push({ key: 'RESIST', name: '比抵抗測定費', spec: '', unit: 'ヶ所', qty: D(p.resistCount), unitPrice: price('RESIST'), remark: '' });

  const techLine: LineDec = { key: 'TECH', name: '技術管理費', spec: '', unit: '式', qty: D(1), unitPrice: workDays.mul(price('TECH')), remark: '' };

  const subtotal = sum([...lines, techLine].map(amountOf));
  const overhead = floor(subtotal.mul(D(p.overheadRate)));
  const gtNet = D(p.gtNet);
  const adjustment = gtNet.minus(subtotal.plus(overhead));
  if (adjustment.gt(0)) warnings.push('端数調整がプラスになっています（グランドテックNET が積上げ額より大きい）');

  return { workDays, detailLines: lines, techLine, subtotal, overhead, adjustment, total: gtNet };
}

export function toLine(l: LineDec): EstimateLine {
  return {
    key: l.key,
    name: l.name,
    spec: l.spec,
    unit: l.unit,
    qty: l.qty.toNumber(),
    unitPrice: l.unitPrice.toNumber(),
    amount: amountOf(l).toNumber(),
    remark: l.remark,
  };
}

export function techRatioOf(m: MasterSnapshot): Dec {
  return D(priceOf(m, SUBMIT_TECH_RATIO_CODE) ?? 0.6);
}
