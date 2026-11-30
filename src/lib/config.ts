/* 可按需修改的配置区：与单文件版一致 */
import { hmToMin } from './time';

export const CONFIG = {
  pomodoroMin: 25,          // 番茄钟固定时长（分钟）
  pomodoroXp: 25,           // 完成一个番茄钟的经验
  flowMinMin: 60,           // 心流达成的最少分钟数
  flowXpFirst: 1.5,         // 心流前 flowMinMin 分钟：每分钟经验
  flowXpExtra: 2,           // 心流超过 flowMinMin 的部分：每分钟经验
  breakMin: 5,              // 番茄钟完成后的休息倒计时（仅提示，不记录）
  longFlowHours: 4,         // 心流进行多久提醒一次"记得结束"
  flowRemindBeforeMin: 10,  // 预约心流提前多久提醒
  workStart: '08:00',       // 工作时间与午休（仅提示，不打断会话）
  workEnd: '18:00',
  lunch: { start: '12:00', end: '13:00' },
  dailyPomodoroGoal: 8,     // 今日番茄钟目标（格子数）
  dayPassXp: 100,           // 当天经验达到多少算"达标"（用于连续天数）
} as const;

export const WORK_START = hmToMin(CONFIG.workStart), WORK_END = hmToMin(CONFIG.workEnd);
export const LUNCH_START = hmToMin(CONFIG.lunch.start), LUNCH_END = hmToMin(CONFIG.lunch.end);

/* 应用名称：页面标题、metadata、导出文件说明都从这里取，改名只改这里 */
export const APP_NAME = '专注骑士';
export const APP_DESC = '番茄钟 × 心流双模式计时，小骑士陪你刷经验、做任务、收下班战报';
export const IDLE_TITLE = `${APP_NAME} · 待命`;
