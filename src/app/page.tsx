'use client';
/* 主页面：数据轮询（会话在服务端计时）、250ms 显示 tick、激励 announce、预约提醒、下班战报、旧数据迁移 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CONFIG, IDLE_TITLE, LUNCH_END, LUNCH_START, WORK_END, WORK_START } from '@/lib/config';
import { calcStats } from '@/lib/rules';
import type { AchState, QuestStat } from '@/lib/rules';
import { WEEK_CN, dateKeyOf, fmtClock, fmtDur, minuteOfDay, msOfDay } from '@/lib/time';
import { nowMs } from '@/lib/client/vtime';
import { api } from '@/lib/client/api';
import { chime, ensureAudio, notify, remindersReady, requestPerms } from '@/lib/client/audio';
import Hud from '@/components/Hud';
import IdleView from '@/components/IdleView';
import RunView, { sessionDisplay, sessionElapsed } from '@/components/RunView';
import DayMap from '@/components/DayMap';
import QuestsPanel from '@/components/QuestsPanel';
import AchievementsPanel from '@/components/AchievementsPanel';
import RecordsPanel from '@/components/RecordsPanel';
import HelpPanel from '@/components/HelpPanel';
import { useOverlays } from '@/components/Overlays';
import type { GameData, Rec, SessionRec, SessionType } from '@/lib/types';

function phaseCopy(m: number) {
  if (m < WORK_START) return `🕐 还没到上班时间（${CONFIG.workStart} 开始）· 想先热个身吗？`;
  if (m >= WORK_END) return `🌙 下班时间（${CONFIG.workEnd} 结束）· 今天辛苦了，想再加练一段也可以`;
  if (m >= LUNCH_START && m < LUNCH_END) return `🍜 午休时间（${CONFIG.lunch.start}–${CONFIG.lunch.end}）· 歇一会儿，或者轻松开一段`;
  return `💼 上班时间（${CONFIG.workStart}–${CONFIG.workEnd}）· 选一个开始吧`;
}

const errText = (e: unknown) => (e instanceof Error ? e.message : '操作失败');

export default function Home() {
  const [records, setRecords] = useState<Record<string, Rec[]>>({});
  const [game, setGame] = useState<GameData | null>(null);
  const [session, setSession] = useState<SessionRec | null>(null);
  const [task, setTask] = useState('');
  const [canUndo, setCanUndo] = useState(false);
  const [remReady, setRemReady] = useState(false);
  const [nowReal, setNowReal] = useState(0);   // 真实时钟：会话计时
  const [nowVirt, setNowVirt] = useState(0);   // 显示时钟：受 ?time= 影响
  const [curDateKey, setCurDateKey] = useState(''); // 挂载后由 effect 填（预渲染期不允许读时钟）

  const statsRef = useRef<ReturnType<typeof calcStats> | null>(null);
  const gameRef = useRef<GameData | null>(null);
  const sessionRef = useRef<SessionRec | null>(null);
  const curDateKeyRef = useRef(curDateKey); curDateKeyRef.current = curDateKey;
  const taskRef = useRef(task); taskRef.current = task;
  const celebratedRef = useRef(new Set<string>());   // 本次页面会话里已庆祝过的键（防 StrictMode 双跑）
  const migratedAskedRef = useRef(false);
  const doStartRef = useRef<(type: SessionType, task?: string) => void>(() => {});

  const stats = useMemo(() => calcStats(records, curDateKey), [records, curDateKey]);
  statsRef.current = stats;
  gameRef.current = game;
  sessionRef.current = session;

  /* ---- 浮层 ---- */
  const overlays = useOverlays(useCallback((kind: 'remind' | 'arrive', bannerTask: string) => {
    if (kind === 'remind') { if (bannerTask) setTask(bannerTask); } // 横幅里填的任务带回任务输入框
    else doStartRef.current('flow', bannerTask);
  }, []));
  const { toast, ask, celebrate, showBanner } = overlays;

  /* ---- 数据刷新 ---- */
  const refreshDataOnly = useCallback(async () => {
    const [recs, g] = await Promise.all([api.records(), api.game()]);
    setRecords(recs.records); setGame(g.game);
  }, []);

  const refreshAll = useCallback(async () => {
    const [recs, g, poll] = await Promise.all([api.records(), api.game(), api.pollSession()]);
    setRecords(recs.records); setGame(g.game); setSession(poll.session);
    if (poll.completed) celebrate('pom', poll.completed);
  }, [celebrate]);

  /* 首次加载 */
  useEffect(() => {
    const dk = dateKeyOf(nowMs());
    curDateKeyRef.current = dk;
    setCurDateKey(dk);
    setNowReal(Date.now()); setNowVirt(nowMs());
    refreshAll().catch(e => toast('⚠️ ' + errText(e)));
  }, [refreshAll, toast]);

  /* 声音解锁：任何点击 / 按键都顺带解锁 */
  useEffect(() => {
    const h = () => ensureAudio();
    window.addEventListener('pointerdown', h);
    window.addEventListener('keydown', h);
    return () => { window.removeEventListener('pointerdown', h); window.removeEventListener('keydown', h); };
  }, []);

  /* 提醒就绪状态轮询（音频解锁 / 通知授权都有结论后收起启用条） */
  useEffect(() => {
    const iv = setInterval(() => setRemReady(remindersReady()), 1000);
    return () => clearInterval(iv);
  }, []);
  const onEnable = useCallback(async () => {
    await requestPerms();
    setRemReady(remindersReady());
  }, []);

  /* ---- 预约提醒 ---- */
  const checkAppointment = useCallback((vr: number) => {
    const a = gameRef.current?.appt;
    if (!a || a.date !== curDateKeyRef.current || a.arrived) return;
    const tMs = msOfDay(curDateKeyRef.current, a.minutes);
    if (vr >= tMs) {
      const next = { ...a, arrived: true };
      setGame(g => (g ? { ...g, appt: next } : g));
      gameRef.current = gameRef.current ? { ...gameRef.current, appt: next } : gameRef.current;
      api.patchGame({ appt: next }).catch(() => {});
      if (vr - tMs <= 60 * 60000) showBanner('arrive', a, 0, taskRef.current); // 错过太久就不再弹
    } else if (!a.reminded && vr >= tMs - CONFIG.flowRemindBeforeMin * 60000) {
      const next = { ...a, reminded: true };
      setGame(g => (g ? { ...g, appt: next } : g));
      gameRef.current = gameRef.current ? { ...gameRef.current, appt: next } : gameRef.current;
      api.patchGame({ appt: next }).catch(() => {});
      showBanner('remind', a, tMs - vr, taskRef.current);
    }
  }, [showBanner]);

  /* ---- 下班战报（每天一次） ---- */
  const checkWorkEnd = useCallback((vr: number) => {
    const g = gameRef.current;
    if (!g || g.report === curDateKeyRef.current || sessionRef.current) return;
    if (minuteOfDay(vr) < WORK_END) return;
    const next = { ...g, report: curDateKeyRef.current };
    setGame(next); gameRef.current = next;
    api.patchGame({ report: curDateKeyRef.current }).catch(() => {});
    const st = statsRef.current;
    if (st?.today.list.length) celebrate('report', st.today);
  }, [celebrate]);

  /* ---- 激励 announce：新成就 / 新任务 / 升级只弹一次，标志写回服务端 ---- */
  useEffect(() => {
    if (!game) return;
    const patches: Record<string, unknown> = {};
    const newAch: AchState[] = [];
    stats.achievements.forEach(a => {
      const key = 'ach:' + a.id;
      if (a.unlocked && !game.ach.includes(a.id) && !celebratedRef.current.has(key)) {
        celebratedRef.current.add(key); newAch.push(a);
      }
    });
    const newQuests: QuestStat[] = [];
    stats.today.quests.forEach(q => {
      const qk = curDateKey + '#' + q.q.id;
      const seen = 'q:' + qk;
      if (q.done && !game.quests.includes(qk) && !celebratedRef.current.has(seen)) {
        celebratedRef.current.add(seen); newQuests.push(q);
      }
    });
    let levelPatch: number | undefined;
    let levelUp = false;
    const lvSeen = 'lv:' + stats.level.lv;
    if (game.level == null) levelPatch = stats.level.lv; // 首次记录当前等级，不庆祝
    else if (stats.level.lv > game.level && !celebratedRef.current.has(lvSeen)) {
      celebratedRef.current.add(lvSeen); levelPatch = stats.level.lv; levelUp = true;
    }
    newAch.forEach(a => celebrate('achievement', a));
    newQuests.forEach(q => celebrate('quest', q.q));
    if (levelUp) celebrate('level', stats.level);
    if (newAch.length) patches.ach = [...game.ach, ...newAch.map(a => a.id)];
    if (newQuests.length) patches.quests = [...game.quests, ...newQuests.map(q => curDateKey + '#' + q.q.id)].slice(-200);
    if (levelPatch !== undefined) patches.level = levelPatch;
    if (Object.keys(patches).length) {
      setGame(prev => (prev ? ({ ...prev, ...patches } as GameData) : prev));
      api.patchGame(patches).catch(() => {});
    }
  }, [stats, game, curDateKey, celebrate]);

  /* ---- 250ms 显示 tick：时钟、标题、跨天、预约、战报 ---- */
  useEffect(() => {
    const iv = setInterval(() => {
      const vr = nowMs();
      const nr = Date.now();
      setNowReal(nr); setNowVirt(vr);
      const dk = dateKeyOf(vr);
      if (dk !== curDateKeyRef.current) { curDateKeyRef.current = dk; setCurDateKey(dk); refreshAll().catch(() => {}); }
      const s = sessionRef.current;
      document.title = s ? sessionDisplay(s, nr).title : IDLE_TITLE;
      checkAppointment(vr);
      checkWorkEnd(vr);
    }, 250);
    const vis = () => { if (!document.hidden) { setNowReal(Date.now()); setNowVirt(nowMs()); refreshAll().catch(() => {}); } };
    document.addEventListener('visibilitychange', vis);
    return () => { clearInterval(iv); document.removeEventListener('visibilitychange', vis); };
  }, [refreshAll, checkAppointment, checkWorkEnd]);

  /* ---- 会话轮询：自动结算番茄钟、心流里程碑提示 ---- */
  useEffect(() => {
    const iv = setInterval(async () => {
      let poll;
      try { poll = await api.pollSession(); } catch { return; } // 网络失败下个周期再试
      setSession(poll.session);
      if (poll.completed) {
        celebrate('pom', poll.completed);
        refreshDataOnly().catch(() => {}); // 新记录落库了，把记录 / 激励进度刷进来
      }
      if (poll.justReached) {
        toast(`🌊 心流已达成！继续专注，每分钟 +${CONFIG.flowXpExtra} 经验`);
        chime('reached');
        notify('🌊 心流已达成', `已经专注满 ${CONFIG.flowMinMin} 分钟，坚持越久经验越多`);
      }
      if (poll.justLong) {
        toast(`⏰ 心流已进行 ${CONFIG.longFlowHours} 小时，如果已经结束请点「结束心流」`);
        notify('⏰ 心流还在进行中', `已经 ${CONFIG.longFlowHours} 小时了，记得结束时点击「结束心流」`);
      }
      const g = gameRef.current;
      const next = g ? { ...g, breakUntil: poll.breakUntil } : g;
      setGame(next); gameRef.current = next;
    }, 2000);
    return () => clearInterval(iv);
  }, [celebrate, toast, refreshDataOnly]);

  /* ---- 操作 ---- */
  const doStart = useCallback(async (type: SessionType, startTask?: string) => {
    try {
      const t = (startTask ?? taskRef.current).trim();
      const r = await api.startSession(type, t);
      setSession(r.session);
      const g = gameRef.current;
      if (g) {
        const next = { ...g, breakUntil: 0, appt: g.appt && g.appt.date === curDateKeyRef.current ? null : g.appt };
        setGame(next); gameRef.current = next;
      }
      chime('start');
    } catch (e) { toast('⚠️ ' + errText(e)); }
  }, [toast]);
  doStartRef.current = doStart;

  const doPause = useCallback(async () => {
    const s = sessionRef.current;
    if (!s) return;
    try {
      const r = await api.pause(!s.pausedAt);
      setSession(r.session);
    } catch (e) { toast('⚠️ ' + errText(e)); }
  }, [toast]);

  const doEnd = useCallback(async () => {
    const s = sessionRef.current;
    if (!s) return;
    const elapsed = sessionElapsed(s, Date.now());
    const min = Math.floor(elapsed / 60000);

    if (s.type === 'pomodoro') {
      const r = await ask({
        title: '提前结束番茄钟？',
        body: `当前 ${fmtDur(elapsed / 1000)}，不满 ${CONFIG.pomodoroMin} 分钟。结束后这次会记为未完成，没有任何经验奖励。`,
        okText: '确认结束', cancelText: '继续专注',
      });
      if (!r.ok) return;
      let res;
      try { res = await api.endSession(); } catch (e) { toast('⚠️ ' + errText(e)); return; }
      setSession(null);
      celebrate('failPom', res.record);
      await refreshDataOnly().catch(() => {});
      return;
    }

    let adjusted: number | undefined;
    if (min > CONFIG.longFlowHours * 60) { // 太长了，可能是忘记结束，允许改成实际时长
      const r = await ask({
        title: '这次心流有点长',
        body: `已经进行 ${fmtDur(min * 60)}。如果是忘记结束，可以把下面的数字改成实际专注的分钟数（不超过 ${min}）。`,
        okText: '按这个时长结束', cancelText: '继续心流', minutes: min, danger: false,
      });
      if (!r.ok) return;
      const v = Math.round(Number(r.minutes));
      if (Number.isFinite(v)) adjusted = Math.min(Math.max(v, 0), min);
    }
    const effMin = adjusted ?? min;
    if (effMin < CONFIG.flowMinMin) {
      const poms = Math.floor(effMin / CONFIG.pomodoroMin);
      const r = await ask({
        title: '结束心流？',
        body: poms
          ? `当前 ${effMin} 分钟，不满 ${CONFIG.flowMinMin} 分钟，心流未达成。将折算 ${poms} 个番茄钟，获得 +${poms * CONFIG.pomodoroXp} 经验。`
          : `当前 ${effMin} 分钟，不满 ${CONFIG.flowMinMin} 分钟，心流未达成，也没有满 ${CONFIG.pomodoroMin} 分钟的部分，这次没有任何奖励。`,
        okText: '确认结束', cancelText: '继续心流',
      });
      if (!r.ok) return;
    }
    let res;
    try { res = await api.endSession(adjusted); } catch (e) { toast('⚠️ ' + errText(e)); return; }
    setSession(null);
    const rec = res.record;
    if (rec.result === 'done') celebrate('flow', rec);
    else if (rec.result === 'converted') celebrate(rec.poms ? 'conv' : 'conv0', rec);
    await refreshDataOnly().catch(() => {});
  }, [ask, celebrate, refreshDataOnly, toast]);

  /* ---- 预约 ---- */
  const setAppt = useCallback((timeVal: string) => {
    if (!timeVal) { toast('请先选择一个时间'); return; }
    const [h, m] = timeVal.split(':').map(Number);
    const minutes = h * 60 + m;
    if (minutes <= minuteOfDay(nowMs())) { toast('请选择今天稍后的时间'); return; }
    const a = { date: curDateKeyRef.current, minutes, reminded: false, arrived: false };
    const g = gameRef.current;
    if (g) { const next = { ...g, appt: a }; setGame(next); gameRef.current = next; }
    api.patchGame({ appt: a }).catch(() => {});
    chime('start');
    toast(`已预约 ${timeVal} 的心流，提前 ${CONFIG.flowRemindBeforeMin} 分钟提醒你`);
  }, [toast]);

  const cancelAppt = useCallback(() => {
    const g = gameRef.current;
    if (g) { const next = { ...g, appt: null }; setGame(next); gameRef.current = next; }
    api.patchGame({ appt: null }).catch(() => {});
    toast('已取消预约');
  }, [toast]);

  /* ---- 旧版 localStorage 数据迁移：首次打开问一次 ---- */
  useEffect(() => {
    if (!game || migratedAskedRef.current) return;
    migratedAskedRef.current = true;
    if (game.migrated || localStorage.getItem('workModeMigrationDeclined')) return;
    (async () => {
      try {
        const raw = localStorage.getItem('workModeRecords.v1');
        const old = raw ? JSON.parse(raw) : null;
        const dayKeys = old && typeof old === 'object'
          ? Object.keys(old).filter(k => /^\d{4}-\d{2}-\d{2}$/.test(k) && Array.isArray(old[k]) && old[k].length)
          : [];
        const total = dayKeys.reduce((n, k) => n + (old[k].length as number), 0);
        if (!total) { await api.patchGame({ migrated: true }); return; }
        const oldGame = (() => { try { return JSON.parse(localStorage.getItem('workModeGame.v1') || '{}'); } catch { return {}; } })();
        const payload = JSON.stringify({
          app: 'dual-mode-work-manager', schema: 1,
          records: Object.fromEntries(dayKeys.map(k => [k, old[k]])),
          game: { level: typeof oldGame.level === 'number' ? oldGame.level : null, ach: Array.isArray(oldGame.ach) ? oldGame.ach : [], quests: Array.isArray(oldGame.quests) ? oldGame.quests : [] },
        });
        const preview = await api.importPreview(payload);
        if (!preview.added && !preview.levelUp) { await api.patchGame({ migrated: true }); return; }
        const answer = await ask({
          title: '发现旧页面数据', danger: false, okText: '导入数据库', cancelText: '暂不导入',
          body: `这个浏览器里有旧版页面的 ${total} 条工作记录（${dayKeys.length} 天）。导入会合并进数据库，重复的自动跳过，现有记录不会被删除。`,
        });
        if (!answer.ok) { localStorage.setItem('workModeMigrationDeclined', '1'); return; }
        const r = await api.importCommit(payload);
        await api.patchGame({ migrated: true });
        await refreshDataOnly();
        toast(`⬆ 已迁移 ${r.added} 条旧记录到数据库`);
      } catch { /* 迁移失败不打断使用，下次打开再试 */ }
    })();
  }, [game, ask, refreshDataOnly, toast]);

  /* ---- 主题色 ---- */
  const uiMode = session?.type ?? 'idle';
  useEffect(() => { document.body.dataset.mode = uiMode; }, [uiMode]);

  if (!game || nowReal === 0) {
    return <div className="app"><header className="panel hud"><div className="clock">加载中…</div></header></div>;
  }

  const virtDate = new Date(nowVirt);
  const clockText = `${dateKeyOf(nowVirt)} 周${WEEK_CN[virtDate.getDay()]} ${fmtClock(nowVirt)}`;
  const todayAppt = game.appt && game.appt.date === curDateKey ? game.appt : null;

  return (
    <div className="app">
      <Hud st={stats} clockText={clockText} />
      <section className="panel">
        <div className="enable-bar" hidden={remReady}>
          <button className="btn ghost" onClick={onEnable}>🔔 点击启用提醒声音和系统通知</button>
        </div>
        {session ? (
          <RunView session={session} now={nowReal} onPause={doPause} onEnd={doEnd} />
        ) : (
          <IdleView
            phaseLine={phaseCopy(minuteOfDay(nowVirt))}
            task={task} setTask={setTask}
            breakRemainMs={Math.max(0, game.breakUntil - nowReal)}
            appt={todayAppt}
            onSetAppt={setAppt} onCancelAppt={cancelAppt} onStart={doStart}
          />
        )}
      </section>
      <QuestsPanel st={stats} />
      <DayMap st={stats} session={session} nowVirt={nowVirt} />
      <AchievementsPanel st={stats} />
      <RecordsPanel
        st={stats} records={records} game={game} curDateKey={curDateKey}
        canUndo={canUndo} setCanUndo={setCanUndo}
        toast={toast} ask={ask} refreshData={refreshDataOnly}
      />
      <HelpPanel />
      {overlays.node}
    </div>
  );
}
