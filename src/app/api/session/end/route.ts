import { NextResponse } from 'next/server';
import { endSession } from '@/lib/session';


/**
 * 结束会话并落库：
 * - 番茄钟：记为未完成，无奖励
 * - 心流满 60 分钟：完成，XP = 1.5/分钟(前60) + 2/分钟(超出)
 * - 心流未满 60 分钟：每满 25 分钟折算 1 个番茄钟（+25 经验/个）
 * body.minutes 可选（超长心流时把时长改成实际专注分钟数，服务端会校验上限）
 */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null) as { minutes?: unknown } | null;
  const result = await endSession(body?.minutes);
  if (result.error) return NextResponse.json({ error: result.error }, { status: 400 });
  return NextResponse.json({ record: result.record });
}
