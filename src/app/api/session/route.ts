import { NextResponse } from 'next/server';
import { settleAndGet, startSession } from '@/lib/session';
import { getGame } from '@/lib/db';


/** 轮询入口：返回会话状态；顺带自动结算满 25 分钟的番茄钟、置心流里程碑标志 */
export async function GET() {
  const poll = await settleAndGet();
  const g = await getGame();
  return NextResponse.json({ ...poll, breakUntil: g.breakUntil, serverNow: Date.now() });
}

/** 开始会话：{ type: 'pomodoro' | 'flow', task } */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null) as { type?: unknown; task?: unknown } | null;
  if (!body || (body.type !== 'pomodoro' && body.type !== 'flow')) {
    return NextResponse.json({ error: 'type 必须是 pomodoro 或 flow' }, { status: 400 });
  }
  const task = typeof body.task === 'string' ? body.task.slice(0, 60).trim() : '';
  const s = await startSession(body.type, task);
  if (!s) return NextResponse.json({ error: '已有会话在进行中' }, { status: 409 });
  return NextResponse.json({ session: s });
}
