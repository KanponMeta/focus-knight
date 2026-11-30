/* 服务端会话逻辑：计时、自动结算、XP 落库。规则与单文件版一致，只是搬到服务器、走真实时钟（不再有 SPEED） */
import { CONFIG } from './config';
import { dateKeyOf, fmtClock } from './time';
import { flowXpFor, convPomsFor } from './rules';
import { getSession, setSessionIfFree, clearSession, patchSession, insertRecord, patchGame, getGame } from './db';
import type { Rec, SessionRec, SessionType, Horse } from './types';

export const HORSE_KEYS: Horse[] = ['white', 'black', 'yellow'];
export const HORSE_NAMES: Record<Horse, string> = { white: '白马', black: '黑马', yellow: '黄马' };

/** 实际专注时长（已扣除暂停），毫秒 */
export function sessionElapsed(s: SessionRec, now = Date.now()) {
  const paused = s.pausedMs + (s.pausedAt ? now - s.pausedAt : 0);
  return Math.max(0, now - s.startedAt - paused);
}

export async function startSession(type: SessionType, task: string): Promise<SessionRec | null> {
  const s: SessionRec = {
    type, startedAt: Date.now(), pausedMs: 0, pausedAt: null, task,
    reached: false, longNotified: false,
    horse: HORSE_KEYS[Math.floor(Math.random() * HORSE_KEYS.length)], // 本场坐骑：随机白马 / 黑马 / 黄马
  };
  if (!(await setSessionIfFree(s))) return null; // 原子判断+写入：已有会话在进行中则拒绝
  const g = await getGame();
  const today = dateKeyOf(Date.now());
  await patchGame({ breakUntil: 0, appt: g.appt && g.appt.date === today ? null : g.appt }); // 预约已兑现
  return s;
}

export async function setPaused(paused: boolean): Promise<SessionRec | null> {
  const s = await getSession();
  if (!s) return null;
  const now = Date.now();
  if (paused && !s.pausedAt) await patchSession({ pausedAt: now });
  else if (!paused && s.pausedAt) await patchSession({ pausedMs: s.pausedMs + (now - s.pausedAt), pausedAt: null });
  return await getSession();
}

async function finishWithRecord(rec: Rec): Promise<Rec> {
  await insertRecord(rec);
  await clearSession();
  return rec;
}

export interface SessionPoll {
  session: SessionRec | null;
  completed: Rec | null;   // 番茄钟刚满 25 分钟自动完成时，返回这条记录
  justReached: boolean;    // 心流刚跨过 60 分钟（前端提示用，只返回一次）
  justLong: boolean;       // 心流刚跨过 4 小时
}

/** 轮询入口：顺带做自动结算（番茄钟满 25 分钟落库） */
export async function settleAndGet(now = Date.now()): Promise<SessionPoll> {
  const s = await getSession();
  if (!s) return { session: null, completed: null, justReached: false, justLong: false };
  const elapsed = sessionElapsed(s, now);
  if (s.type === 'pomodoro' && elapsed >= CONFIG.pomodoroMin * 60000) {
    const endMs = s.pausedAt ? now : Math.min(now, s.startedAt + s.pausedMs + CONFIG.pomodoroMin * 60000);
    const rec: Rec = {
      date: dateKeyOf(s.startedAt), type: 'pomodoro',
      start: fmtClock(s.startedAt), end: fmtClock(endMs),
      minutes: CONFIG.pomodoroMin, result: 'done', task: s.task || '未命名任务', xp: CONFIG.pomodoroXp,
    };
    await finishWithRecord(rec);
    await patchGame({ breakUntil: Date.now() + CONFIG.breakMin * 60000 }); // 休息倒计时只是提示
    return { session: null, completed: rec, justReached: false, justLong: false };
  }
  let justReached = false, justLong = false;
  if (s.type === 'flow' && !s.pausedAt) {
    const min = Math.floor(elapsed / 60000);
    if (!s.reached && min >= CONFIG.flowMinMin) { await patchSession({ reached: true }); s.reached = true; justReached = true; }
    if (!s.longNotified && elapsed >= CONFIG.longFlowHours * 3600000) { await patchSession({ longNotified: true }); s.longNotified = true; justLong = true; }
  }
  return { session: s, completed: null, justReached, justLong };
}

export interface EndResult { record?: Rec; error?: string }

/** 结束会话。minutes 只在长心流时可传：把计时时长改成实际分钟数（不超过已专注时长） */
export async function endSession(minutesArg?: unknown): Promise<EndResult> {
  const s = await getSession();
  if (!s) return { error: '没有进行中的会话' };
  const now = Date.now();
  const elapsed = sessionElapsed(s, now);
  const elapsedMin = Math.floor(elapsed / 60000);
  const task = s.task || '未命名任务';

  if (s.type === 'pomodoro') { // 提前结束：未完成，没有奖励
    const rec: Rec = {
      date: dateKeyOf(s.startedAt), type: 'pomodoro',
      start: fmtClock(s.startedAt), end: fmtClock(now),
      minutes: elapsedMin, result: 'fail', task, xp: 0,
    };
    return { record: await finishWithRecord(rec) };
  }

  let min = elapsedMin;
  if (typeof minutesArg === 'number' && Number.isFinite(minutesArg)) {
    min = Math.min(Math.max(Math.round(minutesArg), 0), elapsedMin);
  }
  const endMs = min < elapsedMin ? s.startedAt + min * 60000 : now; // 改过时长时，结束时刻 = 开始 + 实际分钟
  if (min >= CONFIG.flowMinMin) { // 满 60 分钟：完成
    const rec: Rec = {
      date: dateKeyOf(s.startedAt), type: 'flow',
      start: fmtClock(s.startedAt), end: fmtClock(endMs),
      minutes: min, result: 'done', task, xp: flowXpFor(min),
    };
    return { record: await finishWithRecord(rec) };
  }
  const poms = convPomsFor(min); // 未满 60 分钟：每满 25 分钟折算一个番茄钟
  const rec: Rec = {
    date: dateKeyOf(s.startedAt), type: 'flow',
    start: fmtClock(s.startedAt), end: fmtClock(endMs),
    minutes: min, result: 'converted', poms, task, xp: poms * CONFIG.pomodoroXp,
  };
  return { record: await finishWithRecord(rec) };
}
