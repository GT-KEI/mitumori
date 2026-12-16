import { handle, requireUser } from '@/lib/server/auth';
import { intParam } from '@/lib/server/params';
import { generateExcel, issuerOption, netOption, stampOption } from '@/lib/server/report';
import { parseKinds } from '@/lib/report/templates';

export const runtime = 'nodejs';
export const maxDuration = 60;

/** EXCEL出力（?kinds=A,B,F,G&stamp=0|1&pstamp=0|1&sstamp=0|1&gtnet=0|1&endonet=0|1&genka=0|1&issuer=gt-yamagata|gt|endo）。帳票ごとに1シートの .xlsx を返す */
export const POST = handle(async (req: Request, { params }: { params: { id: string } }) => {
  const user = await requireUser();
  const sp = new URL(req.url).searchParams;
  const kinds = parseKinds(sp.get('kinds'));
  const { xlsx, fileName } = await generateExcel(intParam(params.id), kinds, user, stampOption(sp), netOption(sp), issuerOption(sp));
  return new Response(new Uint8Array(xlsx), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="estimate.xlsx"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
    },
  });
});
