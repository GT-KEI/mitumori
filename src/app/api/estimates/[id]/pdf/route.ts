import { handle, requireUser } from '@/lib/server/auth';
import { intParam } from '@/lib/server/params';
import { generatePdf } from '@/lib/server/report';
import { parseKinds } from '@/lib/report/templates';

export const runtime = 'nodejs';
export const maxDuration = 60;

/** PDF生成（?kinds=A,B,D,E,G&stamp=0|1&net=0|1）。生成したPDFは保存して記録し、そのまま返す */
export const POST = handle(async (req: Request, { params }: { params: { id: string } }) => {
  const user = await requireUser();
  const sp = new URL(req.url).searchParams;
  const kinds = parseKinds(sp.get('kinds'));
  const { pdf, fileName } = await generatePdf(intParam(params.id), kinds, user, sp.get('stamp') !== '0', sp.get('net') !== '0');
  return new Response(new Uint8Array(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="estimate.pdf"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
    },
  });
});
