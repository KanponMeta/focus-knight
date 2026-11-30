/* 客户端 API 封装：全部走 /api/*，错误以 { error } 返回 */
import type { Rec, SessionRec, GameData, SessionType } from '../types';

async function req<T>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, body === undefined ? undefined : {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({})) as T & { error?: string };
  if (!res.ok) throw new Error(data.error || `请求失败（${res.status}）`);
  return data;
}

export interface SessionPollData {
  session: SessionRec | null;
  completed: Rec | null;
  justReached: boolean;
  justLong: boolean;
  breakUntil: number;
  serverNow: number;
}

export const api = {
  pollSession: () => req<SessionPollData>('/api/session'),
  startSession: (type: SessionType, task: string) => req<{ session: SessionRec }>('/api/session', { type, task }),
  pause: (paused: boolean) => req<{ session: SessionRec }>('/api/session/pause', { paused }),
  endSession: (minutes?: number) => req<{ record: Rec }>('/api/session/end', minutes === undefined ? {} : { minutes }),
  records: () => req<{ records: Record<string, Rec[]> }>('/api/records'),
  game: () => req<{ game: GameData }>('/api/game'),
  patchGame: (fields: Record<string, unknown>) => req<{ game: GameData }>('/api/game', fields),
  exportJson: () => req<Record<string, unknown>>('/api/export'),
  importPreview: (text: string) => req<{ added: number; skipped: number; days: number; level: number | null; levelUp: boolean }>('/api/import/preview', { text }),
  importCommit: (text: string) => req<{ addedIds: number[]; added: number; skipped: number; days: number; level: number | null }>('/api/import/commit', { text }),
  importUndo: () => req<{ removed: number }>('/api/import/undo', {}),
};
