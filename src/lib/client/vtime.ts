/* 显示用虚拟时钟：?time=HH:MM:SS 把页面时钟平移到指定时刻（方便测试预约提醒、下班战报）。
   只影响显示与提示判定；会话计时一律以服务器时钟为准。 */

function readOffset(): number {
  if (typeof window === 'undefined') return 0;
  const t = new URLSearchParams(window.location.search).get('time');
  if (!t) return 0;
  const [h, m, s] = t.split(':').map(Number);
  const target = new Date();
  target.setHours(h || 0, m || 0, s || 0, 0);
  return target.getTime() - Date.now();
}

export const TIME_OFFSET = readOffset();
export const nowMs = () => Date.now() + TIME_OFFSET;
