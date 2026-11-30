import { NextResponse } from 'next/server';
import { parseImport, commitImport } from '@/lib/importmerge';


/** 执行导入：{ text } → 记录按 (day, rec_key) 去重只增不删；返回信息供提示与撤销 */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null) as { text?: unknown } | null;
  if (!body || typeof body.text !== 'string') return NextResponse.json({ error: '缺少备份内容' }, { status: 400 });
  try {
    const data = parseImport(body.text);
    const result = await commitImport(data);
    return NextResponse.json(result);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : '导入失败' }, { status: 400 });
  }
}
