'use client';
import { memo } from 'react';
import type { Stats } from '@/lib/rules';

function AchievementsPanel({ st }: { st: Stats }) {
  return (
    <section className="panel">
      <h2><span>🏅 成就墙</span><span className="h2-right">已解锁 {st.achievements.filter(a => a.unlocked).length} / {st.achievements.length}</span></h2>
      <div className="ach-wall">
        {st.achievements.map(a => (
          <div key={a.id} className={'ach' + (a.unlocked ? ' on' : '')}>
            <span className="a-icon">{a.icon}</span>
            <span className="a-name">{a.name}</span>
            <span className="a-desc">{a.desc}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

export default memo(AchievementsPanel);
