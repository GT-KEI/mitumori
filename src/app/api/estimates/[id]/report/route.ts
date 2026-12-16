import { handle, requireUser } from '@/lib/server/auth';
import { intParam } from '@/lib/server/params';
import { issuerOption, netOption, renderHtml, stampOption } from '@/lib/server/report';
import { parseKinds } from '@/lib/report/templates';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** 帳票のHTMLプレビュー（PDFと同じテンプレート） */
export const GET = handle(async (req: Request, { params }: { params: { id: string } }) => {
  const user = await requireUser();
  const sp = new URL(req.url).searchParams;
  const kinds = parseKinds(sp.get('kinds'));
  const html = await renderHtml(intParam(params.id), kinds, user, true, stampOption(sp), netOption(sp), issuerOption(sp));
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
});
