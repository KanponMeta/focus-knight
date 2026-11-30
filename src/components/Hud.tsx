'use client';
import { memo } from 'react';
import { clamp01 } from '@/lib/time';
import { CONFIG } from '@/lib/config';
import type { Stats } from '@/lib/rules';

function Hud({ st, clockText }: { st: Stats; clockText: string }) {
  const level = st.level, next = st.next;
  const span = next ? next.xp - level.xp : 1;
  return (
    <header className="panel hud">
      <div className="hud-left">
        <div className="lv-badge px">LV.{level.lv}</div>
        <div className="lv-info">
          <div className="lv-title">{level.title}</div>
          <div className="bar xp-bar"><i style={{ width: (clamp01((st.totalXp - level.xp) / span) * 100).toFixed(2) + '%' }} /></div>
          <div className="xp-text">{next ? `XP ${st.totalXp} / ${next.xp} · 距离升级还差 ${next.xp - st.totalXp}` : `XP ${st.totalXp} · 已是最高等级`}</div>
        </div>
      </div>
      <div className="hud-right">
        <div className="streak" title={st.today.xp >= CONFIG.dayPassXp ? '今天已达标，连续天数保持' : `今天再得 ${CONFIG.dayPassXp - st.today.xp} 经验即可延续连续天数`}>
          🔥 连续 {st.streak} 天
        </div>
        <div className="clock">{clockText}</div>
      </div>
    </header>
  );
}

export default memo(Hud);
