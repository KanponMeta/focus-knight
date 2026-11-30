/* 基础时间/格式工具：从单文件版逐行移植，前后端共用（都是本机时区） */

export const pad = (n: number) => String(n).padStart(2, '0');
export const WEEK_CN = '日一二三四五六';

export function hmToMin(s: string) { const [h, m] = s.split(':').map(Number); return h * 60 + m; }
export function hmToMinFloat(s: string) { const [h, m, sec] = String(s).split(':').map(Number); return h * 60 + m + (sec || 0) / 60; }
export function dateKeyOf(ms: number) { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
export function addDays(dk: string, n: number) { const d = new Date(dk + 'T00:00:00'); d.setDate(d.getDate() + n); return dateKeyOf(d.getTime()); }
export function fmtClock(ms: number) { const d = new Date(ms); return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`; }
export function fmtDur(sec: number) {
  sec = Math.max(0, Math.floor(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}
export function fmtMinOfDay(min: number) { return `${pad(Math.floor(min / 60))}:${pad(Math.floor(min % 60))}`; }
export function msOfDay(dk: string, minutes: number) { return new Date(dk + 'T00:00:00').getTime() + minutes * 60000; }
export function minuteOfDay(ms: number) { const d = new Date(ms); return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60 + d.getMilliseconds() / 60000; }
export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
export const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
