'use client';
/* 进行中视图：大计时、进度条、骑手动画、实时经验提示、暂停/结束。
   sessionDisplay 供页面设置 document.title 复用。 */
import { useLayoutEffect, useRef } from 'react';
import { CONFIG } from '../lib/config';
import { clamp01, fmtClock, fmtDur } from '../lib/time';
import { TIME_OFFSET } from '../lib/client/vtime';
import { convPomsFor, flowXpFor } from '../lib/rules';
import type { SessionRec } from '../lib/types';

export const HORSE_NAMES: Record<string, string> = { white: '白马', black: '黑马', yellow: '黄马' };

export function sessionElapsed(s: SessionRec, now: number) { // 与服务端同一公式
  const paused = s.pausedMs + (s.pausedAt ? now - s.pausedAt : 0);
  return Math.max(0, now - s.startedAt - paused);
}

/** 会话的展示值：大计时、徽标、进度等（页面标题与 RunView 共用） */
export function sessionDisplay(s: SessionRec, now: number) {
  const elapsed = sessionElapsed(s, now);
  if (s.type === 'pomodoro') {
    const totalMs = CONFIG.pomodoroMin * 60000;
    return {
      elapsed,
      progress: clamp01(elapsed / totalMs),
      badge: '🍅 番茄钟',
      bigTime: fmtDur(Math.ceil((totalMs - elapsed) / 1000)),
      title: `🍅 ${fmtDur(Math.ceil((totalMs - elapsed) / 1000))} · 番茄钟`,
    };
  }
  const needMs = CONFIG.flowMinMin * 60000;
  const extra = elapsed >= needMs;
  const lapMs = extra ? (elapsed - needMs) % needMs : elapsed;
  return {
    elapsed,
    progress: clamp01(lapMs / needMs),
    badge: s.reached ? '🌊 心流 · 已达成' : '🌊 心流',
    bigTime: fmtDur(elapsed / 1000),
    title: `🌊 ${fmtDur(elapsed / 1000)} · 心流`,
  };
}

interface Props {
  session: SessionRec;
  now: number;               // 真实时间（计时）；页面时钟偏移只用于开始时刻的显示
  onPause: () => void;
  onEnd: () => void;
}

export default function RunView({ session: s, now, onPause, onEnd }: Props) {
  const d = sessionDisplay(s, now);
  const elapsed = d.elapsed;
  const paused = !!s.pausedAt;

  /* 骑手位置：模仿旧版的直接改样式（含满 1 小时跳回时禁用过渡） */
  const riderRef = useRef<HTMLDivElement>(null);
  const riderPos = useRef(0);
  useLayoutEffect(() => {
    const el = riderRef.current;
    if (!el) return;
    const progress = d.progress;
    const jumpBack = progress < riderPos.current - 0.2; // 心流满 1 小时，进度条从头再跑
    if (jumpBack) el.style.transition = 'none';
    el.style.left = `clamp(calc(var(--fw) / 2), ${(progress * 100).toFixed(3)}%, calc(100% - var(--fw) / 2))`;
    if (jumpBack) { void el.offsetWidth; el.style.transition = ''; }
    riderPos.current = progress;
  }, [d.progress]);

  let label: string, xpLive: string, endText: string, fillW: string, deep: boolean;
  if (s.type === 'pomodoro') {
    fillW = d.progress === 0 && d.elapsed === 0 ? '0%' : (d.progress * 100).toFixed(2) + '%';
    deep = false;
    label = paused ? '已暂停 · 计时冻结' : `保持专注，满 ${CONFIG.pomodoroMin} 分钟自动完成`;
    xpLive = `完成后 +${CONFIG.pomodoroXp} 经验 · 已专注 ${Math.floor(elapsed / 60000)} 分钟`;
    endText = '提前结束';
  } else {
    const needMs = CONFIG.flowMinMin * 60000;
    const min = Math.floor(elapsed / 60000);
    const extra = elapsed >= needMs;
    const lapMs = extra ? (elapsed - needMs) % needMs : elapsed;
    fillW = (clamp01(lapMs / needMs) * 100).toFixed(2) + '%';
    deep = extra;
    const lapNo = extra ? 2 + Math.floor((elapsed - needMs) / needMs) : 1;
    label = paused ? '已暂停 · 计时冻结'
      : extra ? `心流已达成 · 正在第 ${lapNo} 小时，每分钟 +${CONFIG.flowXpExtra} 经验`
      : `还差 ${fmtDur((needMs - elapsed) / 1000)} 达成心流（满 ${CONFIG.flowMinMin} 分钟）`;
    const poms = convPomsFor(min);
    xpLive = s.reached ? `现在结束 +${flowXpFor(min)} 经验`
      : poms ? `心流未达成 · 现在结束折算 ${poms} 个番茄钟，+${poms * CONFIG.pomodoroXp} 经验`
      : '心流未达成 · 现在结束没有任何奖励';
    endText = '结束心流';
  }

  const startVirt = s.startedAt + TIME_OFFSET;
  return (
    <div>
      <div className="run-head">
        <span className="run-badge">{s.type === 'pomodoro' ? d.badge : d.badge}</span>
        <span className="run-task">{`${fmtClock(startVirt).slice(0, 5)} 开始 · ${s.task || '未命名任务'} · 🐴 ${HORSE_NAMES[s.horse] || '白马'}`}</span>
      </div>
      <div className="big-time px">{d.bigTime}</div>
      <div className="bar-wrap">
        <div className="rider-lane">
          <div className="rider" id="rider" data-horse={s.horse} ref={riderRef}><i className="rider-art" /></div>
        </div>
        <div className="bar big-bar"><i className={deep ? 'deep' : ''} style={{ width: fillW }} /></div>
      </div>
      <div className="timer-label">{label}</div>
      <div className="xp-live">{xpLive}</div>
      <div className="controls">
        <button className="btn ghost" id="pauseBtn" onClick={onPause}>{paused ? '▶ 继续' : '⏸ 暂停'}</button>
        <button className="btn danger" id="endBtn" onClick={onEnd}>{endText}</button>
      </div>
    </div>
  );
}
