/* 规则与统计：从单文件版逐行移植。calcStats 改为接收 (allRecords, curDateKey) 参数，其余公式不变 */
import { CONFIG } from './config';
import { addDays } from './time';
import type { Rec, DayStat, QuestDef, QuestStat } from './types';

export type { QuestDef, QuestStat };

export const QUESTS: QuestDef[] = [
  { id: 'pom4', icon: '🍅', name: '完成 4 个番茄钟', target: 4, xp: 20, value: d => d.poms },
  { id: 'pomGoal', icon: '🏆', name: `完成 ${CONFIG.dailyPomodoroGoal} 个番茄钟`, target: CONFIG.dailyPomodoroGoal, xp: 30, value: d => d.poms },
  { id: 'flow1', icon: '🌊', name: '完成 1 次心流', target: 1, xp: 20, value: d => d.flows },
  { id: 'flow2', icon: '🌊', name: '完成 2 次心流', target: 2, xp: 20, value: d => d.flows },
];

export const LEVELS = [
  { lv: 1, title: '见习学徒', xp: 0 },      { lv: 2, title: '番茄新兵', xp: 200 },
  { lv: 3, title: '专注工匠', xp: 600 },    { lv: 4, title: '心流行者', xp: 1400 },
  { lv: 5, title: '节奏大师', xp: 2600 },   { lv: 6, title: '深度猎人', xp: 4400 },
  { lv: 7, title: '时间领主', xp: 7000 },   { lv: 8, title: '传奇专注者', xp: 10500 },
  { lv: 9, title: '心流宗师', xp: 15000 },  { lv: 10, title: '永恒大师', xp: 21000 },
];

export interface Facts { totalPoms: number; totalFlows: number; bestDayPoms: number; longestFlow: number; bestStreak: number; level: number; }
export interface AchDef { id: string; icon: string; name: string; desc: string; test: (s: Facts) => boolean; }

export const ACHIEVEMENTS: AchDef[] = [
  { id: 'first_pom', icon: '🍅', name: '初次收获', desc: '完成第 1 个番茄钟', test: s => s.totalPoms >= 1 },
  { id: 'first_flow', icon: '🌊', name: '初入心流', desc: '完成第 1 次心流', test: s => s.totalFlows >= 1 },
  { id: 'day4', icon: '⚔️', name: '小试身手', desc: '单日完成 4 个番茄钟', test: s => s.bestDayPoms >= 4 },
  { id: 'day8', icon: '🏆', name: '今日告捷', desc: '单日完成 8 个番茄钟', test: s => s.bestDayPoms >= 8 },
  { id: 'flow90', icon: '⏱️', name: '深度一小时', desc: '单次心流满 90 分钟', test: s => s.longestFlow >= 90 },
  { id: 'flow120', icon: '👑', name: '心流大师', desc: '单次心流满 120 分钟', test: s => s.longestFlow >= 120 },
  { id: 'pom50', icon: '🧺', name: '番茄收藏家', desc: '累计 50 个番茄钟', test: s => s.totalPoms >= 50 },
  { id: 'pom100', icon: '📜', name: '百番茄传说', desc: '累计 100 个番茄钟', test: s => s.totalPoms >= 100 },
  { id: 'flow10', icon: '🔮', name: '心流常客', desc: '累计 10 次心流', test: s => s.totalFlows >= 10 },
  { id: 'streak3', icon: '🔥', name: '三日连胜', desc: '连续 3 天经验达标', test: s => s.bestStreak >= 3 },
  { id: 'streak7', icon: '🌋', name: '七日连胜', desc: '连续 7 天经验达标', test: s => s.bestStreak >= 7 },
  { id: 'lv10', icon: '🌟', name: '传奇大师', desc: '达到 Lv.10', test: s => s.level >= 10 },
];

/* 心流完成的经验：前 flowMinMin 分钟每分钟 flowXpFirst，超出部分每分钟 flowXpExtra */
export const flowXpFor = (min: number) =>
  Math.round(CONFIG.flowXpFirst * Math.min(min, CONFIG.flowMinMin) + CONFIG.flowXpExtra * Math.max(0, min - CONFIG.flowMinMin));
/* 心流未达成时折算的番茄钟个数：每满 pomodoroMin 分钟 1 个 */
export const convPomsFor = (min: number) => Math.floor(min / CONFIG.pomodoroMin);

export function recPoms(r: Rec) {   // 这条记录折合几个番茄钟
  if (r.type === 'pomodoro') return r.result === 'fail' ? 0 : 1;
  if (r.type === 'flow' && r.result === 'converted') return r.poms || 0;
  return 0;
}
export function recFlows(r: Rec) { return r.type === 'flow' && (r.result === 'done' || !r.result) ? 1 : 0; }
export function recXp(r: Rec) {
  if (typeof r.xp === 'number') return r.xp;
  return r.minutes || (r.type === 'flow' ? 90 : CONFIG.pomodoroMin); // 旧版记录
}

export function dayStats(dk: string, allRecords: Record<string, Rec[]>): DayStat {
  const list = allRecords[dk] || [];
  const d: DayStat = { dk, list, poms: 0, flows: 0, xp: 0, quests: [] };
  list.forEach(r => { d.poms += recPoms(r); d.flows += recFlows(r); d.xp += recXp(r); });
  QUESTS.forEach(q => {
    const raw = q.value(d);
    const done = raw >= q.target;
    if (done) d.xp += q.xp;
    d.quests.push({ q, done, raw });
  });
  return d;
}

export function levelFor(xp: number) {
  let idx = 0;
  for (let i = 0; i < LEVELS.length; i++) if (xp >= LEVELS[i].xp) idx = i;
  return Object.assign({ i: idx }, LEVELS[idx]);
}

export interface AchState extends AchDef { unlocked: boolean; }
export interface Stats {
  today: DayStat;
  days: Record<string, DayStat>;
  totalXp: number; totalPoms: number; totalFlows: number;
  bestDayPoms: number; longestFlow: number;
  streak: number; bestStreak: number;
  level: ReturnType<typeof levelFor>;
  next: (typeof LEVELS)[number] | null;
  achievements: AchState[];
}

export function calcStats(allRecords: Record<string, Rec[]>, curDateKey: string): Stats {
  const days: Record<string, DayStat> = {};
  let totalXp = 0, totalPoms = 0, totalFlows = 0, bestDayPoms = 0, longestFlow = 0;
  Object.keys(allRecords).forEach(dk => {
    const d = dayStats(dk, allRecords); days[dk] = d;
    totalXp += d.xp; totalPoms += d.poms; totalFlows += d.flows;
    if (d.poms > bestDayPoms) bestDayPoms = d.poms;
    d.list.forEach(r => { if (r.type === 'flow' && r.result === 'done' && (r.minutes || 0) > longestFlow) longestFlow = r.minutes ?? 0; });
  });

  const passed = (dk: string) => !!days[dk] && days[dk].xp >= CONFIG.dayPassXp;
  /* 当前连续：今天已达标就从今天往前数，否则从昨天往前数（今天还有机会延续） */
  let cursor = passed(curDateKey) ? curDateKey : addDays(curDateKey, -1);
  let streak = 0;
  while (passed(cursor) && streak < 100000) { streak++; cursor = addDays(cursor, -1); }
  /* 历史最长连续 */
  const keys = Object.keys(days).filter(passed).sort();
  let bestStreak = streak;
  for (let i = 0; i < keys.length; i++) {
    let run = 1;
    while (i + run < keys.length && addDays(keys[i + run - 1], 1) === keys[i + run]) run++;
    if (run > bestStreak) bestStreak = run;
    i += run - 1;
  }

  const level = levelFor(totalXp);
  const facts: Facts = { totalPoms, totalFlows, bestDayPoms, longestFlow, bestStreak, level: level.lv };
  return {
    today: days[curDateKey] || dayStats(curDateKey, allRecords), days, totalXp, totalPoms, totalFlows,
    bestDayPoms, longestFlow, streak, bestStreak, level, next: LEVELS[level.i + 1] || null,
    achievements: ACHIEVEMENTS.map(a => Object.assign({}, a, { unlocked: !!a.test(facts) })),
  };
}
