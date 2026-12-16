// 帳票の生成（権限チェック・PDF化・保存・記録）
import { prisma } from './db';
import { HttpError, canSeeInternal } from './auth';
import { audit } from './audit';
import { htmlToPdf } from './pdf';
import { putFile } from './storage';
import { loadFull, toInput } from '../estimate/service';
import { personStampDataUris, stampDataUris } from './stamps';
import { renderExcel } from '../report/excel';
import { VIEWER_KINDS, issuerOf, kindsOf, renderReport, setsOf, type Issuer, type ReportData, type ReportKind } from '../report/templates';
import type { CalcResult, EstimateFormat, MasterSnapshot } from '../calc/types';
import { safeFileName } from '../format';
import type { SessionPayload } from '../session';

/** 表紙に載せる社内の金額。genka＝手入力用の表紙の原価計 */
export type NetOption = { gt: boolean; endo: boolean; genka: boolean };
const ALL_NET: NetOption = { gt: true, endo: true, genka: false };

/** ?gtnet=0|1&endonet=0|1（省略時は載せる）&genka=0|1（省略時は載せない） */
export function netOption(sp: URLSearchParams): NetOption {
  return { gt: sp.get('gtnet') !== '0', endo: sp.get('endonet') !== '0', genka: sp.get('genka') === '1' };
}

/** 表紙の押印。company＝社印、cost＝現場担当印、submit＝営業担当印 */
export type StampOption = { company: boolean; cost: boolean; submit: boolean };

/** ?stamp=0|1（社印。省略時は押す）&pstamp=0|1（現場担当印。省略時は stamp と同じ）&sstamp=0|1（営業担当印。省略時は pstamp と同じ） */
export function stampOption(sp: URLSearchParams): StampOption {
  const company = sp.get('stamp') !== '0';
  const flag = (key: string, otherwise: boolean) => (sp.get(key) === null ? otherwise : sp.get(key) !== '0');
  const cost = flag('pstamp', company);
  return { company, cost, submit: flag('sstamp', cost) };
}

/** ?issuer=gt-yamagata|gt|endo（手入力用の表紙の自社名。省略時は gt-yamagata） */
export function issuerOption(sp: URLSearchParams): Issuer | undefined {
  const id = sp.get('issuer');
  const issuer = issuerOf(id);
  if (id && !issuer) throw new HttpError(400, '表紙社名の指定が不正です');
  return issuer;
}

export async function reportData(id: number, user: SessionPayload, stamp: StampOption, net: NetOption = ALL_NET, issuer?: Issuer): Promise<ReportData> {
  const e = await loadFull(id);
  const input = toInput(e);
  const names = { cost: (stamp.cost && input.basic.costPerson) || '', submit: (stamp.submit && input.basic.submitPerson) || '' };
  const persons = await personStampDataUris([names.cost, names.submit]);
  return {
    estimateNo: e.estimateNo,
    version: e.version,
    input,
    master: e.snapshot!.masterJson as unknown as MasterSnapshot,
    result: e.result!.resultJson as unknown as CalcResult,
    // 社印マスタ（DB）。登録が無い会社は社名から角印を自動生成
    stamps: stamp.company ? await stampDataUris(['GT', 'ENDO']) : undefined,
    // 担当者印。押印する担当だけ
    personStamps: { cost: persons[names.cost], submit: persons[names.submit] },
    net,
    issuer,
    genka: net.genka && canSeeInternal(user.role), // 原価計算は閲覧者に見せない
  };
}

/** viewer は D・E・F・G と手入力用の I・J のみ */
export function checkKinds(kinds: ReportKind[], user: SessionPayload) {
  if (!kinds.length) throw new HttpError(400, '帳票を選択してください');
  if (!canSeeInternal(user.role) && kinds.some((k) => !VIEWER_KINDS.includes(k))) {
    throw new HttpError(403, 'この帳票を出力する権限がありません');
  }
}

/** 見積の形式に無い帳票（手入力用の見積に A など）は出さない */
function checkFormat(kinds: ReportKind[], d: ReportData) {
  if (kinds.some((k) => !kindsOf(d.input.format).includes(k))) throw new HttpError(400, 'この見積の形式では出力できない帳票です');
}

export async function renderHtml(id: number, kinds: ReportKind[], user: SessionPayload, screen: boolean, stamp: StampOption, net: NetOption = ALL_NET, issuer?: Issuer) {
  checkKinds(kinds, user);
  const d = await reportData(id, user, stamp, net, issuer);
  checkFormat(kinds, d);
  return renderReport(kinds, d, { screen });
}

function setName(kinds: ReportKind[], format: EstimateFormat | undefined) {
  const key = [...kinds].sort().join(',');
  const s = setsOf(format).find((x) => [...x.kinds].sort().join(',') === key);
  return s?.name ?? `帳票${[...kinds].sort().join('')}`;
}

export async function generatePdf(id: number, kinds: ReportKind[], user: SessionPayload, stamp: StampOption, net: NetOption = ALL_NET, issuer?: Issuer) {
  checkKinds(kinds, user);
  const d = await reportData(id, user, stamp, net, issuer);
  checkFormat(kinds, d);
  const pdf = await htmlToPdf(renderReport(kinds, d));
  const fileName = `${safeFileName(`${d.estimateNo}${d.input.basic.projectName}${setName(kinds, d.input.format)}`)}_v${d.version}.pdf`;
  const stored = await putFile(`pdfs/${id}/${Date.now()}_${fileName}`, pdf, 'application/pdf');
  await prisma.estimatePdf.create({
    data: { estimateId: id, version: d.version, kind: kinds.join(','), fileName, filePath: stored, createdBy: user.uid },
  });
  await audit(user.uid, 'pdf', `estimate:${id}`, { version: d.version, kinds, stamp, net, issuer: issuer?.id });
  return { pdf, fileName };
}

/** EXCEL出力：選んだ帳票を1シートずつにした .xlsx（保存はせず操作ログだけ残す） */
export async function generateExcel(id: number, kinds: ReportKind[], user: SessionPayload, stamp: StampOption, net: NetOption = ALL_NET, issuer?: Issuer) {
  checkKinds(kinds, user);
  const d = await reportData(id, user, stamp, net, issuer);
  checkFormat(kinds, d);
  const xlsx = await renderExcel(kinds, d);
  const fileName = `${safeFileName(`${d.estimateNo}${d.input.basic.projectName}${setName(kinds, d.input.format)}`)}_v${d.version}.xlsx`;
  await audit(user.uid, 'excel', `estimate:${id}`, { version: d.version, kinds, stamp, net, issuer: issuer?.id });
  return { xlsx, fileName };
}
