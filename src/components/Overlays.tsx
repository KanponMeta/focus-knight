'use client';
/* 浮层系统：toast、确认框（Promise 风格 askDialog）、庆祝队列 + 粒子、预约提醒横幅。
   交互与文案从单文件版逐行移植，DOM 操作换成 React 状态。 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { CONFIG } from '@/lib/config';
import { fmtMinOfDay, pick } from '@/lib/time';
import type { Appt, QuestDef, Rec, DayStat } from '@/lib/types';
import type { AchState } from '@/lib/rules';
import { chime, notify } from '@/lib/client/audio';

export interface AskSpec {
  title: string; body: string;
  okText?: string; cancelText?: string; danger?: boolean; minutes?: number | null;
}
export interface AskResult { ok: boolean; minutes: string | null }

type CeleKind = 'pom' | 'failPom' | 'flow' | 'conv' | 'conv0' | 'quest' | 'achievement' | 'level' | 'report';
interface CeleView { icon: string; title: string; body: string; chimeKind?: string; burst?: string[]; notifyText?: [string, string]; closeAfterMs: number }
interface Particle { id: number; emoji: string; dx: number; dy: number; rot: number }

const CHEERS: Record<string, string[]> = {
  pom: ['干得漂亮！', '又啃掉一块硬骨头', '专注力 +1', '这一段很扎实', '节奏稳住了'],
  flow: ['深度工作的高手！', '这就是心流的力量', '无人能挡的专注', '今天的大 boss 被你拿下了'],
  fail: ['没关系，下一段再来', '状态是练出来的', '缓一缓，重新出发'],
};

function celeView(kind: CeleKind, data: unknown): CeleView {
  const r = data as Rec;
  switch (kind) {
    case 'pom': return { icon: '🍅', title: `番茄钟完成  +${r.xp} 经验`, body: pick(CHEERS.pom), chimeKind: 'done', burst: ['🍅', '⭐', '🔥'], notifyText: ['🍅 番茄钟完成', `+${r.xp} 经验，休息一下再开始下一个`], closeAfterMs: 3200 };
    case 'failPom': return { icon: '🌱', title: `番茄钟未完成（${r.minutes} 分钟）`, body: `还差 ${CONFIG.pomodoroMin - (r.minutes || 0)} 分钟。${pick(CHEERS.fail)}`, chimeKind: 'fail', closeAfterMs: 3200 };
    case 'flow': return { icon: '🌊', title: `心流完成  +${r.xp} 经验`, body: `${r.minutes} 分钟深度专注，${pick(CHEERS.flow)}`, chimeKind: 'flow', burst: ['🌊', '⭐', '💜', '✨'], notifyText: ['🌊 心流完成', `${r.minutes} 分钟，+${r.xp} 经验`], closeAfterMs: 3200 };
    case 'conv': return { icon: '🍅', title: `心流未达成 · 折算 ${r.poms} 个番茄钟`, body: `${r.minutes} 分钟，折算 +${r.xp} 经验。下次撑过 ${CONFIG.flowMinMin} 分钟，经验更多`, chimeKind: 'done', closeAfterMs: 3200 };
    case 'conv0': return { icon: '🌱', title: `心流未达成（${r.minutes} 分钟）`, body: `不足 ${CONFIG.pomodoroMin} 分钟，没有折算。${pick(CHEERS.fail)}`, chimeKind: 'fail', closeAfterMs: 3200 };
    case 'quest': { const q = data as QuestDef; return { icon: '🎯', title: `任务达成：${q.name}`, body: `奖励 +${q.xp} 经验`, chimeKind: 'ding', closeAfterMs: 3200 }; }
    case 'achievement': { const a = data as AchState; return { icon: a.icon, title: `🏅 成就解锁：${a.name}`, body: a.desc, chimeKind: 'ding', burst: ['⭐', '🏅', '✨'], closeAfterMs: 3200 }; }
    case 'level': { const l = data as { lv: number; title: string }; return { icon: '⬆️', title: `LEVEL UP!  Lv.${l.lv} ${l.title}`, body: '坚持正在累积，获得新称号', chimeKind: 'level', burst: ['⭐', '🌟', '✨', '🎉'], closeAfterMs: 3200 }; }
    case 'report': { const d = data as DayStat; return { icon: '🌙', title: '下班啦，今日战报', body: `🍅 ${d.poms} 个番茄钟 · 🌊 ${d.flows} 次心流 · 今日 +${d.xp} 经验`, chimeKind: 'flow', closeAfterMs: 8000 }; }
  }
}

export interface Overlays {
  toast: (msg: string) => void;
  ask: (spec: AskSpec) => Promise<AskResult>;
  celebrate: (kind: CeleKind, data: unknown) => void;
  showBanner: (kind: 'remind' | 'arrive', appt: Appt, remainMs: number, currentTask: string) => void;
  node: ReactNode;
}

export function useOverlays(onBannerEvent: (kind: 'remind' | 'arrive', task: string) => void): Overlays {
  const [toastMsg, setToastMsg] = useState('');
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMsg(''), 5000);
  }, []);

  /* ---- 确认框 ---- */
  const [askSpec, setAskSpec] = useState<AskSpec | null>(null);
  const askSpecRef = useRef<AskSpec | null>(null);
  askSpecRef.current = askSpec;
  const [adjValue, setAdjValue] = useState('');
  const askResolver = useRef<((r: AskResult) => void) | null>(null);
  const adjRef = useRef<HTMLInputElement>(null);
  const ask = useCallback((spec: AskSpec) => new Promise<AskResult>(resolve => {
    askResolver.current = resolve;
    setAdjValue(spec.minutes == null ? '' : String(spec.minutes));
    setAskSpec(spec);
    setTimeout(() => (spec.minutes == null ? null : adjRef.current)?.focus(), 30);
  }), []);
  const closeAsk = useCallback((ok: boolean) => {
    setAskSpec(null);
    const resolve = askResolver.current;
    askResolver.current = null;
    resolve?.({ ok, minutes: ok && askSpecRef.current?.minutes != null ? adjRef.current?.value ?? null : null });
  }, []);

  /* ---- 庆祝队列 ---- */
  const [cele, setCele] = useState<CeleView | null>(null);
  const celeQueue = useRef<{ kind: CeleKind; data: unknown }[]>([]);
  const celeShowing = useRef(false);
  const celeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pumpCele = useCallback(() => {
    if (celeShowing.current || !celeQueue.current.length) return;
    const { kind, data } = celeQueue.current.shift()!;
    const c = celeView(kind, data);
    setCele(c);
    celeShowing.current = true;
    if (c.chimeKind) chime(c.chimeKind);
    if (c.burst) burst(c.burst);
    if (c.notifyText) notify(c.notifyText[0], c.notifyText[1]);
    if (celeTimer.current) clearTimeout(celeTimer.current);
    celeTimer.current = setTimeout(closeCele, c.closeAfterMs);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const closeCele = useCallback(() => {
    setCele(null);
    celeShowing.current = false;
    pumpCele();
  }, [pumpCele]);
  const celebrate = useCallback((kind: CeleKind, data: unknown) => {
    celeQueue.current.push({ kind, data });
    pumpCele();
  }, [pumpCele]);

  /* ---- 粒子 ---- */
  const [particles, setParticles] = useState<Particle[]>([]);
  const partId = useRef(0);
  const burst = useCallback((emojis: string[]) => {
    const made: Particle[] = [];
    for (let i = 0; i < 22; i++) {
      const ang = Math.random() * Math.PI * 2, dist = 120 + Math.random() * 180;
      made.push({
        id: ++partId.current, emoji: pick(emojis),
        dx: Math.cos(ang) * dist, dy: Math.sin(ang) * dist - 80,
        rot: Math.random() * 720 - 360,
      });
    }
    setParticles(ps => [...ps, ...made]);
    setTimeout(() => setParticles(ps => ps.filter(p => !made.some(m => m.id === p.id))), 1400);
  }, []);

  /* ---- 预约提醒横幅 ---- */
  const [banner, setBanner] = useState<{ kind: 'remind' | 'arrive'; appt: Appt; remainMin: number } | null>(null);
  const [bannerTask, setBannerTask] = useState('');
  const showBanner = useCallback((kind: 'remind' | 'arrive', appt: Appt, remainMs: number, currentTask: string) => {
    setBanner({ kind, appt, remainMin: Math.max(1, Math.round(remainMs / 60000)) });
    if (kind === 'remind') { setBannerTask(currentTask); notify('⏰ 心流准备提醒', `预约的心流约 ${Math.max(1, Math.round(remainMs / 60000))} 分钟后开始`); }
    else notify('🌊 心流时间到了', `预约的 ${fmtMinOfDay(appt.minutes)} 心流可以开始了`);
    chime(kind === 'remind' ? 'remind' : 'arrive');
  }, []);
  const bannerOk = useCallback(() => {
    const kind = banner?.kind;
    setBanner(null);
    if (kind) onBannerEvent(kind, bannerTask);
  }, [banner, bannerTask, onBannerEvent]);

  /* 清理定时器 */
  useEffect(() => () => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    if (celeTimer.current) clearTimeout(celeTimer.current);
  }, []);

  const node = (
    <>
      {banner && (
        <div className="banner">
          <div className="dialog">
            {banner.kind === 'remind' ? (
              <>
                <h3>⏰ 心流准备提醒</h3>
                <p>预约的心流 {fmtMinOfDay(banner.appt.minutes)} 约 {banner.remainMin} 分钟后开始。放下手头琐事，准备好水和资料。</p>
                <div className="task-row banner-task">
                  <label htmlFor="bannerTask">心流任务</label>
                  <input id="bannerTask" type="text" maxLength={60} placeholder="可选：这次心流要做什么" value={bannerTask}
                    onChange={e => setBannerTask(e.target.value)} />
                </div>
                <div className="banner-actions">
                  <button className="btn" onClick={bannerOk}>✔ 知道了，开始准备</button>
                </div>
              </>
            ) : (
              <>
                <h3>🌊 预约的心流时间到了</h3>
                <p>准备好就开始吧，满 {CONFIG.flowMinMin} 分钟才算心流，坚持越久经验越多。</p>
                <div className="banner-actions">
                  <button className="btn ghost" onClick={() => setBanner(null)}>稍后再说</button>
                  <button className="btn" onClick={bannerOk}>🌊 立即开始心流</button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {askSpec && (
        <div className="modal" onKeyDown={e => { if (e.key === 'Escape') closeAsk(false); }}>
          <div className="dialog">
            <h3>{askSpec.title}</h3>
            <p>{askSpec.body}</p>
            {askSpec.minutes != null && (
              <div className="adj-row">
                <label htmlFor="adjInput">实际专注分钟数</label>
                <input id="adjInput" ref={adjRef} type="number" min={0} value={adjValue} onChange={e => setAdjValue(e.target.value)} />
              </div>
            )}
            <div className="controls">
              <button className="btn ghost" onClick={() => closeAsk(false)}>{askSpec.cancelText || '取消'}</button>
              <button className={'btn' + (askSpec.danger === false ? '' : ' danger')} onClick={() => closeAsk(true)}>{askSpec.okText || '确认'}</button>
            </div>
          </div>
        </div>
      )}

      {cele && (
        <div className="cele" onClick={closeCele}>
          <div className="dialog">
            <div className="cele-icon">{cele.icon}</div>
            <h3>{cele.title}</h3>
            <p>{cele.body}</p>
          </div>
        </div>
      )}

      {particles.map(p => (
        <span key={p.id} className="particle" style={{ '--dx': `${p.dx}px`, '--dy': `${p.dy}px`, '--rot': `${p.rot}deg` } as CSSProperties}>{p.emoji}</span>
      ))}

      <div className={'toast' + (toastMsg ? ' show' : '')}>{toastMsg}</div>
    </>
  );

  return { toast, ask, celebrate, showBanner, node };
}
