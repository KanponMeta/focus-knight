/* 导入 / 迁移：解析与合并规则从单文件版移植。合并改为直接写 PostgreSQL：
   记录按 (day, rec_key) 去重只增不删，撤销按插入返回的 id 精确移除。 */
import { listRecords, insertRecord, deleteRecordsByIds, patchGame, getGame, getRawGame, recKeyOf, isRec } from './db';
import type { Rec, GameData } from './types';

export const DATA_APP = 'dual-mode-work-manager', DATA_SCHEMA = 1;

export function parseImport(text: string): { app?: string; schema?: number; records: Record<string, unknown[]>; game?: unknown } {
  let data: unknown;
  try { data = JSON.parse(text); } catch { throw new Error('文件不是有效的 JSON，可能已损坏，或不是本应用导出的备份。'); }
  const d = data as Record<string, unknown>;
  if (!d || typeof d !== 'object' || Array.isArray(d)) throw new Error('文件内容不是本应用导出的备份。');
  if (d.app && d.app !== DATA_APP) throw new Error('这不是本应用导出的备份文件。');
  if (!d.records || typeof d.records !== 'object' || Array.isArray(d.records)) throw new Error('文件里没有工作记录，不是本应用导出的备份。');
  if (typeof d.schema === 'number' && d.schema > DATA_SCHEMA) throw new Error('这个备份来自更新版本的页面，请先更新本文件再导入。');
  return d as { app?: string; schema?: number; records: Record<string, unknown[]>; game?: unknown };
}

const recTime = (r: Rec) => r.start || r.time || r.startedAt || '';
const byTime = (a: Rec, b: Rec) => (recTime(a) < recTime(b) ? -1 : recTime(a) > recTime(b) ? 1 : 0);

export interface MergeSummary { added: number; skipped: number; days: number; level: number | null; levelUp: boolean }

/** 只算不写：给出将新增多少、跳过多少、等级会到多少 */
export async function mergeImport(data: { records: Record<string, unknown[]>; game?: unknown }): Promise<MergeSummary> {
  const have = new Set<string>();
  for (const list of Object.values(await listRecords())) for (const r of list) have.add(r.date + '|' + recKeyOf(r));
  const g = await getGame();
  let added = 0, skipped = 0;
  const days = new Set<string>();
  const ig = (data.game && typeof data.game === 'object' ? data.game : {}) as { level?: unknown; ach?: unknown; quests?: unknown };
  Object.keys(data.records).forEach(dk => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dk)) return;
    (Array.isArray(data.records[dk]) ? data.records[dk] : []).filter(isRec).forEach(r => {
      if (have.has(dk + '|' + recKeyOf(r))) { skipped++; return; }
      have.add(dk + '|' + recKeyOf(r));
      added++; days.add(dk);
    });
  });
  const levelNum = Math.max(g.level || 0, typeof ig.level === 'number' ? ig.level : 0);
  const level = levelNum || g.level;
  return { added, skipped, days: days.size, level, levelUp: levelNum > (g.level || 0) };
}

export interface CommitResult { addedIds: number[]; added: number; skipped: number; days: number; level: number | null }

/** 执行合并：记录逐条插入（数据库去重，顺序 await 保持 id 顺序 = 完成顺序），激励进度取并集 / 较高等级，并记下撤销信息 */
export async function commitImport(data: { records: Record<string, unknown[]>; game?: unknown }): Promise<CommitResult> {
  const have = new Set<string>();
  for (const list of Object.values(await listRecords())) for (const r of list) have.add(r.date + '|' + recKeyOf(r));
  const addedIds: number[] = [];
  let skipped = 0;
  const days = new Set<string>();
  const todo: { dk: string; r: Rec }[] = [];
  Object.keys(data.records).forEach(dk => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dk)) return;
    (Array.isArray(data.records[dk]) ? data.records[dk] : []).filter(isRec).forEach(r => {
      const key = recKeyOf(r);
      if (have.has(dk + '|' + key)) { skipped++; return; }
      have.add(dk + '|' + key);
      todo.push({ dk, r });
    });
  });
  todo.sort((a, b) => (a.dk < b.dk ? -1 : a.dk > b.dk ? 1 : byTime(a.r, b.r)));
  for (const { dk, r } of todo) {
    const id = await insertRecord({ ...r, date: dk });
    if (id != null) { addedIds.push(id); days.add(dk); } else skipped++;
  }

  // 激励进度：已提示过的成就、任务取并集，等级取较高者（与旧版一致）
  const g = await getGame();
  const ig = (data.game && typeof data.game === 'object' ? data.game : {}) as { level?: unknown; ach?: unknown; quests?: unknown };
  const union = (mine: string[], theirs: unknown) => [...new Set([...mine, ...(Array.isArray(theirs) ? theirs.filter((x): x is string => typeof x === 'string') : [])])];
  const level = Math.max(g.level || 0, typeof ig.level === 'number' ? ig.level : 0) || g.level;
  await patchGame({ ach: union(g.ach, ig.ach), quests: union(g.quests, ig.quests).slice(-400), level });
  // 撤销信息只在真的有新增时才写：重复导入不能清掉上一次导入的撤销窗口
  if (addedIds.length) await patchGame({ lastImport: { addedIds, level: g.level } });
  return { addedIds, added: addedIds.length, skipped, days: days.size, level };
}

/** 撤销上次导入：只移除那次加进来的记录；等级回滚到导入前 */
export async function undoImport(): Promise<{ removed: number } | null> {
  const li = await getRawGame('lastImport') as { addedIds?: unknown; level?: unknown } | undefined;
  if (!li || !Array.isArray(li.addedIds)) return null;
  const removed = await deleteRecordsByIds(li.addedIds.filter((x): x is number => typeof x === 'number'));
  const g: GameData = await getGame();
  if (li.level === null || li.level === undefined) await patchGame({ level: null });
  else if (typeof li.level === 'number' && g.level != null) await patchGame({ level: Math.min(g.level, li.level) });
  await patchGame({ lastImport: null });
  return { removed };
}
