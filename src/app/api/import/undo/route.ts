import { NextResponse } from 'next/server';
import { undoImport } from '@/lib/importmerge';


/** 撤销上次导入：只移除那次加进来的记录，等级回滚到导入前 */
export async function POST() {
  const r = await undoImport();
  if (!r) return NextResponse.json({ error: '没有可撤销的导入' }, { status: 400 });
  return NextResponse.json(r);
}
