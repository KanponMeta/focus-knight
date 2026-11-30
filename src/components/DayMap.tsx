'use client';
/* 今日地图（8:00–18:00）：整点刻度、午休段、已完成的会话色块、进行中的闪烁块、当前时间指针 */
import { memo } from 'react';
import { CONFIG, LUNCH_END, LUNCH_START, WORK_END, WORK_START } from '../lib/config';
import { fmtMinOfDay, hmToMinFloat, minuteOfDay, pad } from '../lib/time';
import { TIME_OFFSET } from '../lib/client/vtime';
import { recLine } from '../lib/client/recview';
import type { Stats } from '../lib/rules';
import type { Rec, SessionRec } from '../lib/types';

const tlPct = (min: number) => ((min - WORK_START) / (WORK_END - WORK_START)) * 100;

interface Props { st: Stats; session: SessionRec | null; nowVirt: number }

function DayMap({ st, session, nowVirt }: Props) {
  const ticks: number[] = [];
  for (let h = Math.floor(WORK_START / 60) + 1; h * 60 < WORK_END; h++) ticks.push(h * 60);
  const labels: number[] = [];
  for (let h = WORK_START / 60; h <= WORK_END / 60; h++) labels.push(h * 60);

  const blocks = st.today.list
    .filter((r): r is Rec & { start: string; end: string } => !!(r.start && r.end))
    .map(r => {
    const s = Math.max(hmToMinFloat(r.start), WORK_START), e = Math.min(hmToMinFloat(r.end), WORK_END);
    if (e - s < 0.5) return null; // 完全在工作时间之外
    const state = r.result === 'fail' ? ' fail' : r.result === 'converted' ? ' conv' : '';
    return {
      key: `${r.date}|${r.start}|${r.end}|${r.type}|${r.result}`,
      cls: 'sess' + (r.type === 'flow' ? ' flow' : '') + state,
      left: tlPct(s), width: Math.max(0.4, tlPct(e) - tlPct(s)),
      title: recLine(r, 0).title,
    };
  }).filter(Boolean) as { key: string; cls: string; left: number; width: number; title: string }[];

  /* 进行中的会话显示为闪烁色块 */
  let live: { left: number; width: number; flow: boolean } | null = null;
  if (session) {
    const sMin = Math.max(minuteOfDay(session.startedAt + TIME_OFFSET), WORK_START);
    const eMin = Math.min(minuteOfDay(nowVirt), WORK_END);
    if (eMin - sMin >= 0.2) live = { left: tlPct(sMin), width: Math.max(0.4, tlPct(eMin) - tlPct(sMin)), flow: session.type === 'flow' };
  }

  const m = minuteOfDay(nowVirt);
  const markerVisible = m >= WORK_START && m <= WORK_END;

  return (
    <section className="panel">
      <h2><span>🗺️ 今日地图</span><span className="h2-right">8:00–18:00 · 午休 {CONFIG.lunch.start}–{CONFIG.lunch.end}</span></h2>
      <div className="day-bar">
        {ticks.map(t => <i key={t} className="hour-tick" style={{ left: tlPct(t) + '%' }} />)}
        <div className="lunch-seg" style={{ left: tlPct(LUNCH_START) + '%', width: (tlPct(LUNCH_END) - tlPct(LUNCH_START)) + '%' }}>
          <span className="lunch-label">午休</span>
        </div>
        {blocks.map(b => (
          <div key={b.key} className={b.cls} style={{ left: b.left + '%', width: b.width + '%' }} title={b.title} />
        ))}
        {live && (
          <div className={'sess' + (live.flow ? ' flow' : '') + ' live'}
            style={{ left: live.left + '%', width: live.width + '%' }} title="进行中" />
        )}
        <div className="time-marker" hidden={!markerVisible} style={{ left: tlPct(m) + '%' }}>
          <span className="marker-label">{fmtMinOfDay(m)}</span>
        </div>
      </div>
      <div className="hour-labels">
        {labels.map(t => (
          <span key={t} style={{ left: tlPct(t) + '%' }}
            className={t === WORK_START ? 'first' : t === WORK_END ? 'last' : ''}>{pad(t / 60)}:00</span>
        ))}
      </div>
    </section>
  );
}

export default memo(DayMap);
