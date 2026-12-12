// 帳票の生成（権限チェック・PDF化・保存・記録）
import { prisma } from './db';
import { HttpError, canSeeInternal } from './auth';
import { audit } from './audit';
import { htmlToPdf } from './pdf';
import { putFile } from './storage';
import { loadFull, toInput } from '../estimate/service';
import { stampDataUris } from './stamps';
import { REPORT_SETS, VIEWER_KINDS, renderReport, type ReportData, type ReportKind } from '../report/templates';
import type { CalcResult, MasterSnapshot } from '../calc/types';
import { safeFileName } from '../format';
import type { SessionPayload } from '../session';

export async function reportData(id: number, stamp = false, net = true): Promise<ReportData> {
  const e = await loadFull(id);
  return {
    estimateNo: e.estimateNo,
    version: e.version,
    input: toInput(e),
    master: e.snapshot!.masterJson as unknown as MasterSnapshot,
    result: e.result!.resultJson as unknown as CalcResult,
    // 社印マスタ（DB）。登録が無い会社は社名から角印を自動生成
    stamps: stamp ? await stampDataUris(['GT', 'ENDO']) : undefined,
    hideNet: !net,
  };
}

/** viewer は D・E・F・G のみ */
export function checkKinds(kinds: ReportKind[], user: SessionPayload) {
  if (!kinds.length) throw new HttpError(400, '帳票を選択してください');
  if (!canSeeInternal(user.role) && kinds.some((k) => !VIEWER_KINDS.includes(k))) {
    throw new HttpError(403, 'この帳票を出力する権限がありません');
  }
}

export async function renderHtml(id: number, kinds: ReportKind[], user: SessionPayload, screen: boolean, stamp: boolean, net = true) {
  checkKinds(kinds, user);
  return renderReport(kinds, await reportData(id, stamp, net), { screen });
}

function setName(kinds: ReportKind[]) {
  const key = [...kinds].sort().join(',');
  const s = REPORT_SETS.find((x) => [...x.kinds].sort().join(',') === key);
  return s?.name ?? `帳票${[...kinds].sort().join('')}`;
}

export async function generatePdf(id: number, kinds: ReportKind[], user: SessionPayload, stamp: boolean, net = true) {
  checkKinds(kinds, user);
  const d = await reportData(id, stamp, net);
  const pdf = await htmlToPdf(renderReport(kinds, d));
  const fileName = `${safeFileName(`${d.estimateNo}${d.input.basic.projectName}${setName(kinds)}`)}_v${d.version}.pdf`;
  const stored = await putFile(`pdfs/${id}/${Date.now()}_${fileName}`, pdf, 'application/pdf');
  await prisma.estimatePdf.create({
    data: { estimateId: id, version: d.version, kind: kinds.join(','), fileName, filePath: stored, createdBy: user.uid },
  });
  await audit(user.uid, 'pdf', `estimate:${id}`, { version: d.version, kinds, stamp, net });
  return { pdf, fileName };
}
