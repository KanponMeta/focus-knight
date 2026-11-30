'use client';
import { memo } from 'react';
import { clamp01 } from '@/lib/time';
import { CONFIG } from '@/lib/config';
import type { Stats } from '@/lib/rules';

function QuestsPanel({ st }: { st: Stats }) {
  const d = st.today, goal = CONFIG.dailyPomodoroGoal;
  return (
    <section className="panel">
      <h2><span>📜 今日任务</span><span className="h2-right">今日 +{d.xp} 经验</span></h2>
      <div className="slots-row">
        <div className="pom-slots">{Array.from({ length: goal }, (_, i) => <i key={i} className={i < d.poms ? 'slot on' : 'slot'} />)}</div>
        <span className="slots-text">{d.poms > goal ? `今日 ${d.poms} 个，超额 ${d.poms - goal} 个！` : `今日 ${d.poms} / ${goal} 个番茄钟`}</span>
      </div>
      <ul className="quest-list">
        {d.quests.map(q => (
          <li key={q.q.id} className={q.done ? 'done' : ''}>
            <span className="q-icon">{q.done ? '✅' : q.q.icon}</span>
            <span className="q-name">{q.q.name}</span>
            <span className="q-prog">{Math.min(q.raw, q.q.target)}/{q.q.target}</span>
            <span className="q-reward">+{q.q.xp} 经验</span>
            <div className="bar"><i style={{ width: (clamp01(q.raw / q.q.target) * 100).toFixed(1) + '%' }} /></div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default memo(QuestsPanel);
