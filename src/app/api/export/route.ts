import { NextResponse } from 'next/server';
import { listRecords, getGame, patchGame, countDays } from '@/lib/db';
import { APP_NAME } from '@/lib/config';


const DATA_APP = 'dual-mode-work-manager', DATA_SCHEMA = 1;

/** 导出 JSON 备份：结构与旧版 buildExport 完全一致，旧页面导入本备份也能用 */
export async function GET() {
  const all = await listRecords();
  const days = Object.keys(all).filter(dk => /^\d{4}-\d{2}-\d{2}$/.test(dk) && all[dk].length).sort();
  const records: Record<string, unknown[]> = {};
  days.forEach(dk => { records[dk] = all[dk]; });
  const g = await getGame();
  await patchGame({ lastExport: Date.now() });
  return NextResponse.json({
    app: DATA_APP, schema: DATA_SCHEMA, exportedAt: new Date().toISOString(),
    about: `${APP_NAME}的工作记录与激励进度。导入时按记录去重合并，不会删除现有记录。`,
    days: days.length, records,
    game: { level: g.level, ach: g.ach.slice(), quests: g.quests.slice() },
  });
}

/** 导出前的状态行（有多少天、上次导出时间） */
export async function POST() {
  const g = await getGame();
  return NextResponse.json({ days: await countDays(), lastExport: g.lastExport });
}
