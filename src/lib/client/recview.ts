/* 记录展示工具：行文案与编号规则从单文件版移植（记录面板和今日地图共用） */
import { CONFIG } from '../config';
import { recXp } from '../rules';
import type { Rec } from '../types';

export interface RecLine { icon: string; title: string; meta: string; xp: number; dim: boolean }

export function recLine(r: Rec, n: number): RecLine {
  const span = r.start && r.end ? `${r.start.slice(0, 5)}–${r.end.slice(0, 5)} · ` : '';
  if (r.type === 'pomodoro') {
    if (r.result === 'fail') return { icon: '🍅', title: '番茄钟未完成', meta: `${span}${r.minutes} 分钟 · `, xp: 0, dim: true };
    const old = r.start ? '' : `${r.time || ''} 完成 · `;
    return { icon: '🍅', title: `第 ${n} 个番茄钟`, meta: `${span}${old}${r.minutes || CONFIG.pomodoroMin} 分钟 · `, xp: recXp(r), dim: false };
  }
  if (r.result === 'converted') return { icon: '🌊', title: r.poms ? `心流未达成 · 折算 ${r.poms} 个番茄钟` : '心流未达成', meta: `${span}${r.minutes} 分钟 · `, xp: r.poms ? recXp(r) : 0, dim: true };
  if (!r.result) return { icon: '🌊', title: `深度心流 ${r.block || ''}`, meta: `${r.startedAt || ''} 开始 · ${r.minutes || 90} 分钟 · `, xp: recXp(r), dim: false }; // 旧版记录
  return { icon: '🌊', title: `第 ${n} 次心流`, meta: `${span}${r.minutes} 分钟 · `, xp: recXp(r), dim: false };
}

/** 给完成的番茄钟 / 心流编号（fail / converted 不占号） */
export function numberRecords(list: Rec[]): number[] {
  let pn = 0, fn = 0;
  return list.map(r => {
    if (r.type === 'pomodoro' && r.result !== 'fail') { pn++; return pn; }
    if (r.type === 'flow' && r.result !== 'converted') { fn++; return fn; }
    return 0;
  });
}
