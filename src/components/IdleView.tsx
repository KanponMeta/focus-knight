'use client';
/* 待命视图：阶段提示、任务输入、开始按钮、休息 chip、预约行 */
import { useEffect, useRef, useState } from 'react';
import { CONFIG } from '../lib/config';
import { fmtDur, fmtMinOfDay } from '../lib/time';
import type { Appt, SessionType } from '../lib/types';

interface Props {
  phaseLine: string;
  task: string;
  setTask: (v: string) => void;
  breakRemainMs: number;
  appt: Appt | null;          // 已是今天（或展示为无预约）
  onSetAppt: (timeValue: string) => void;
  onCancelAppt: () => void;
  onStart: (type: SessionType) => void;
}

export default function IdleView({ phaseLine, task, setTask, breakRemainMs, appt, onSetAppt, onCancelAppt, onStart }: Props) {
  const [timeVal, setTimeVal] = useState('');
  const timeRef = useRef<HTMLInputElement>(null);
  useEffect(() => { // 有预约时把时间回填到输入框（正在输入时不打断）
    if (appt && document.activeElement !== timeRef.current) setTimeVal(fmtMinOfDay(appt.minutes));
  }, [appt]);

  const has = !!appt;
  return (
    <div>
      <div className="phase-line">{phaseLine}</div>
      <div className="task-row">
        <label htmlFor="taskInput">当前任务</label>
        <input id="taskInput" type="text" maxLength={60} value={task}
          placeholder="可选：接下来要做什么？会随这次番茄钟 / 心流一起记录"
          onChange={e => setTask(e.target.value)} />
      </div>
      <div className="start-row">
        <button className="btn start pom" id="startPomBtn" onClick={() => onStart('pomodoro')}>🍅 开始番茄钟<small>固定 25 分钟 · 完成 +25 经验</small></button>
        <button className="btn start flow" id="startFlowBtn" onClick={() => onStart('flow')}>🌊 开始心流<small>至少 60 分钟 · 越长经验越多</small></button>
      </div>
      <div className="break-chip" hidden={breakRemainMs <= 0}>
        ☕ 休息中 {breakRemainMs > 0 ? fmtDur(breakRemainMs / 1000) : ''} · 随时可以开始下一个
      </div>
      <div className="appt-row">
        <span>预约心流</span>
        <input type="time" id="apptTime" ref={timeRef} value={timeVal} onChange={e => setTimeVal(e.target.value)} />
        <button className="btn ghost small" id="apptBtn" onClick={() => onSetAppt(timeVal)}>{has ? '修改时间' : '预约'}</button>
        <button className="btn ghost small" id="apptCancelBtn" hidden={!has} onClick={onCancelAppt}>取消</button>
        <span className="appt-info">{has ? `已预约 ${fmtMinOfDay(appt.minutes)}${appt.arrived ? '（已到时间）' : ''}，提前 ${CONFIG.flowRemindBeforeMin} 分钟提醒` : ''}</span>
      </div>
    </div>
  );
}
