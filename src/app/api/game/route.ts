import { NextResponse } from 'next/server';
import { getGame, patchGame } from '@/lib/db';
import type { GameData } from '@/lib/types';


/** 激励进度与标志 */
export async function GET() {
  return NextResponse.json({ game: await getGame() });
}

/**
 * 客户端回写"已提示过"标志 / 预约 / 战报标志 / 迁移标志。
 * breakUntil（番茄钟完成时服务器写）、lastExport（导出接口写）、lastImport（导入接口写）不在这里开放。
 */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  if (!body || typeof body !== 'object') return NextResponse.json({ error: '请求体不是对象' }, { status: 400 });
  const fields: Partial<GameData> = {};
  for (const key of ['ach', 'quests', 'level', 'appt', 'report', 'migrated'] as const) {
    if (key in body) (fields as Record<string, unknown>)[key] = body[key];
  }
  await patchGame(fields);
  return NextResponse.json({ game: await getGame() });
}
