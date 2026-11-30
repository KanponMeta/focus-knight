import { NextResponse } from 'next/server';
import { setPaused } from '@/lib/session';


/** 暂停 / 继续：{ paused: boolean }。暂停期间不计入时长 */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null) as { paused?: unknown } | null;
  if (!body || typeof body.paused !== 'boolean') {
    return NextResponse.json({ error: 'paused 必须是布尔值' }, { status: 400 });
  }
  const s = await setPaused(body.paused);
  if (!s) return NextResponse.json({ error: '没有进行中的会话' }, { status: 400 });
  return NextResponse.json({ session: s });
}
