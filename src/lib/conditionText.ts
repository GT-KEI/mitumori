// 見積条件文のテキスト読み込み（マスタ管理「見積条件文」）

/** テキストを読む。UTF-8 として読めなければシフトJIS（Windows のメモ帳の古い既定）として読む */
export async function readText(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buf);
  } catch {
    return new TextDecoder('shift_jis').decode(buf);
  }
}

/** 1行＝1件。空行は飛ばし、行頭の番号（①、1. 、(1) など）は外す（番号は帳票で自動採番） */
export function parseConditionText(text: string): string[] {
  return text
    .replace(/^\uFEFF/, '')
    .split(/\r\n|\r|\n/)
    .map((l) =>
      l
        .trim()
        .replace(/^(?:[\u2460-\u2473\u3251-\u325F\u32B1-\u32BF]|[(（]?[0-9０-９]{1,2}[)）.．、:：]|[0-9０-９]{1,2}\s)\s*/, '')
        .trim(),
    )
    .filter((l) => l.length > 0);
}
