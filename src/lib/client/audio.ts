/* 声音（Web Audio 合成，无外部文件）与系统通知：从单文件版逐行移植 */
'use client';

let audioCtx: AudioContext | null = null;
let permRequested = false; // 是否点过"启用提醒"（通知授权被浏览器忽略时也收起按钮）

export function ensureAudio() {
  if (!audioCtx) {
    try { audioCtx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)(); } catch { /* 无 AudioContext */ }
  }
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
  return audioCtx;
}

function tone(freq: number, delaySec: number, durSec: number, vol = 0.16) {
  const ctx = ensureAudio(); if (!ctx) return;
  try {
    const t0 = ctx.currentTime + delaySec;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + durSec);
    o.connect(g); g.connect(ctx.destination);
    o.start(t0); o.stop(t0 + durSec + 0.05);
  } catch { /* 忽略音频错误 */ }
}

export function chime(kind: string) {
  if (kind === 'done') { tone(880, 0, .14); tone(880, .2, .14); tone(1174, .4, .42); }                          // 番茄钟完成
  else if (kind === 'flow') { tone(660, 0, .2); tone(880, .2, .2); tone(1046, .4, .2); tone(1318, .6, .5); }     // 心流完成
  else if (kind === 'level') { tone(523, 0, .16); tone(659, .16, .16); tone(784, .32, .16); tone(1046, .48, .16); tone(784, .66, .16); tone(1046, .82, .5); } // 升级
  else if (kind === 'ding') { tone(1046, 0, .12); tone(1568, .14, .4); }                                         // 任务 / 成就
  else if (kind === 'reached') { tone(1046, 0, .12); tone(1318, .14, .12); tone(1568, .28, .5); }                // 心流达成 60 分钟
  else if (kind === 'remind') { tone(660, 0, .28); tone(880, .32, .28); tone(1046, .64, .5); }                   // 预约提醒
  else if (kind === 'arrive') { tone(880, 0, .22); tone(1174, .26, .45); }                                       // 预约时间到
  else if (kind === 'fail') { tone(392, 0, .2); tone(330, .22, .3); }                                            // 未完成（柔和）
  else { tone(587, 0, .12); tone(784, .14, .2); }                                                                // 开始
}

export function notify(title: string, body: string) {
  try {
    if ('Notification' in window && Notification.permission === 'granted') new Notification(title, { body });
  } catch { /* 忽略通知错误 */ }
}

/* 只有用户明确点击"启用提醒"时，才申请系统通知权限 */
export async function requestPerms() {
  permRequested = true;
  ensureAudio();
  try {
    if ('Notification' in window && Notification.permission === 'default') {
      await Promise.resolve(Notification.requestPermission()).catch(() => {});
    }
  } catch { /* 忽略 */ }
}

/* 声音已解锁，且通知权限已有结论（允许 / 不允许 / 浏览器不支持 / 用户已点过启用） */
export function remindersReady() {
  const audioReady = !!(audioCtx && audioCtx.state === 'running');
  const notifDecided = permRequested || !('Notification' in window) || Notification.permission !== 'default';
  return audioReady && notifDecided;
}
