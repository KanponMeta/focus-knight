import { NextResponse } from 'next/server';
import { listRecords } from '@/lib/db';

/** 全部记录，按天分组：{ 'YYYY-MM-DD': [原始记录对象...] }。带 request 参数确保每次请求实时读库 */
export async function GET(request: Request) {
  void new URL(request.url).searchParams; // 引用请求使其成为动态路由
  return NextResponse.json({ records: await listRecords() });
}
