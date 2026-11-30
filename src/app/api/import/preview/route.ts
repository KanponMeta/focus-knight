import { NextResponse } from 'next/server';
import { parseImport, mergeImport } from '@/lib/importmerge';


/** 导入预检：{ text } → 只算不写，返回将新增 / 跳过多少、等级会到多少 */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null) as { text?: unknown } | null;
  if (!body || typeof body.text !== 'string') return NextResponse.json({ error: '缺少备份内容' }, { status: 400 });
  try {
    const data = parseImport(body.text);
    const merged = await mergeImport(data);
    return NextResponse.json(merged);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : '解析失败' }, { status: 400 });
  }
}
