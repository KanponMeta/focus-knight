/* 前后端共享的数据类型。记录对象与单文件版字段一致（含旧版兼容字段），导入/导出才能往返无损 */

export type Horse = 'white' | 'black' | 'yellow';
export type SessionType = 'pomodoro' | 'flow';

/* 一条工作记录。新记录只有上面这些字段；导入的旧版备份可能带 time / startedAt / block */
export interface Rec {
  date: string;                                   // YYYY-MM-DD
  type: SessionType;
  start?: string;                                 // 'HH:MM:SS'
  end?: string;
  minutes?: number;
  result?: 'done' | 'fail' | 'converted' | '';
  poms?: number;                                  // result==='converted' 时：折算的番茄钟个数
  task?: string;
  xp?: number;
  /* 旧版记录兼容字段 */
  time?: string;
  startedAt?: number;
  block?: string;
  [k: string]: unknown;
}

/* 进行中的会话（存 PostgreSQL 的 session 表） */
export interface SessionRec {
  type: SessionType;
  startedAt: number;                              // 服务器真实时间戳
  pausedMs: number;
  pausedAt: number | null;
  task: string;
  reached: boolean;                               // 心流满 60 分钟
  longNotified: boolean;                          // 心流满 4 小时
  horse: Horse;
}

export interface Appt {                          // 预约的心流
  date: string;
  minutes: number;                                // 当天分钟数
  reminded: boolean;
  arrived: boolean;
}

export interface QuestDef {
  id: string; icon: string; name: string; target: number; xp: number;
  value: (d: { poms: number; flows: number }) => number;
}

export interface QuestStat { q: QuestDef; done: boolean; raw: number; }

export interface DayStat {
  dk: string; list: Rec[]; poms: number; flows: number; xp: number; quests: QuestStat[];
}

/* 激励进度与标志（PostgreSQL 的 game 表，key-value） */
export interface GameData {
  ach: string[];                                  // 已提示过的成就 id
  quests: string[];                               // 已提示过的任务 'YYYY-MM-DD#id'
  level: number | null;                           // 已提示到的等级
  appt: Appt | null;
  report: string | null;                          // 已显示过下班战报的日期
  breakUntil: number;                             // 休息截止（服务器真实时间戳）
  lastExport: number | null;
  migrated: boolean;                              // 旧 localStorage 数据已迁移过
}
