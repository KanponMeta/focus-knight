'use client';
/* 记录面板：今日列表、历史折叠、导出 JSON / 导入 JSON / 导出 CSV / 撤销导入、状态行 */
import { memo, useRef } from 'react';
import { CONFIG } from '../lib/config';
import { dateKeyOf, fmtClock } from '../lib/time';
import { recXp } from '../lib/rules';
import { recLine, numberRecords } from '../lib/client/recview';
import { downloadFile } from '../lib/client/download';
import { api } from '../lib/client/api';
import type { AskResult, AskSpec } from './Overlays';
import type { Stats } from '../lib/rules';
import type { GameData, Rec } from '../lib/types';

interface Props {
  st: Stats;
  records: Record<string, Rec[]>;
  game: GameData;
  curDateKey: string;
  canUndo: boolean;
  setCanUndo: (v: boolean) => void;
  toast: (msg: string) => void;
  ask: (spec: AskSpec) => Promise<AskResult>;
  refreshData: () => Promise<void>;
}

function RecLi({ r, n }: { r: Rec; n: number }) {
  const line = recLine(r, n);
  return (
    <li className={'rec' + (line.dim ? ' dim' : '')}>
      <span className="rec-icon">{line.icon}</span>
      <span className="rec-main"><b>{line.title}</b><span className="rec-task">{r.task || '未命名任务'}</span></span>
      <span className="rec-meta">{line.meta}{line.xp ? '' : '无奖励'}{line.xp ? <span className="gain">+{line.xp} 经验</span> : null}</span>
    </li>
  );
}

function RecordsPanel({ st, records, game, curDateKey, canUndo, setCanUndo, toast, ask, refreshData }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);

  async function exportJson() {
    const data = await api.exportJson();
    downloadFile(`工作记录-${curDateKey}.json`, new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' }));
    await refreshData();
    toast(`⬇ 已导出 ${data.days as number} 天的记录`);
  }

  function exportCsv() {
    const rows: (string | number)[][] = [['日期', '类型', '开始', '结束', '时长(分钟)', '结果', '任务', '经验']];
    Object.keys(records).sort().forEach(dk => (records[dk] || []).forEach(r => {
      const result = ({ done: '完成', fail: '未完成', converted: '心流未达成，折算番茄钟' } as Record<string, string>)[r.result || ''] || '完成';
      rows.push([
        dk, r.type === 'pomodoro' ? '番茄钟' : '心流',
        r.start || r.startedAt || '', r.end || r.time || '',
        r.minutes || (r.type === 'flow' ? 90 : CONFIG.pomodoroMin), result, r.task || '', recXp(r),
      ]);
    }));
    const csv = '\uFEFF' + rows.map(row => row.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
    downloadFile('工作记录导出.csv', new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    toast('⬇ CSV 已导出');
  }

  async function importJson(file: File) {
    let preview;
    try {
      const text = await file.text();
      preview = await api.importPreview(text);
    } catch (e) {
      toast('⚠️ ' + (e instanceof Error ? e.message : '读取失败'));
      return;
    }
    const levelUp = (preview.level ?? 0) > (game.level || 0);
    if (!preview.added && !levelUp) { toast('文件里的记录都已经存在，没有需要导入的内容'); return; }
    const body = !preview.added
      ? `文件里的记录都已经存在，只会把已达到的等级更新为 Lv.${preview.level}。导入后可以撤销。`
      : `将新增 ${preview.added} 条记录（来自 ${preview.days} 天）` + (preview.skipped ? `，另有 ${preview.skipped} 条与现有记录重复，会跳过` : '') + '。现有记录不会被删除或覆盖，导入后可以撤销。';
    const answer = await ask({ title: '导入备份？', danger: false, okText: '确认导入', cancelText: '取消', body });
    if (!answer.ok) return;
    let committed;
    try {
      committed = await api.importCommit(await file.text());
    } catch (e) {
      toast('⚠️ ' + (e instanceof Error ? e.message : '导入失败'));
      return;
    }
    setCanUndo(true);
    await refreshData();
    toast(committed.added ? `⬆ 已导入 ${committed.added} 条记录` : `⬆ 记录没有变化，等级进度已更新为 Lv.${committed.level ?? game.level}`);
  }

  async function undoImport() {
    const r = await api.importUndo().catch(() => null);
    if (!r) { toast('没有可撤销的导入'); return; }
    setCanUndo(false);
    await refreshData();
    toast(`↩ 已撤销上次导入，移除了 ${r.removed} 条记录`);
  }

  const d = st.today;
  const days = Object.keys(records).filter(dk => (records[dk] || []).length).length;
  const historyKeys = Object.keys(records)
    .filter(dk => dk !== curDateKey && (records[dk] || []).length)
    .sort().reverse();

  return (
    <section className="panel">
      <h2><span>📒 记录</span><span className="h2-right">{`🍅 ${d.poms} 个番茄钟 · 🌊 ${d.flows} 次心流 · +${d.xp} 经验`}</span></h2>
      <ul className="record-list">
        {!d.list.length
          ? <li className="today-empty">今天还没有记录。开始第一个番茄钟或心流吧 ✨</li>
          : (() => {
            const nums = numberRecords(d.list);
            return d.list.map((r, i) => <RecLi key={i} r={r} n={nums[i]} />);
          })()}
      </ul>
      <div id="historyWrap">
        {historyKeys.map(dk => {
          const h = st.days[dk];
          const list = records[dk] || [];
          const nums = numberRecords(list);
          return (
            <details key={dk} data-dk={dk}>
              <summary>{`📅 ${dk} · 🍅 ${h ? h.poms : 0} 个番茄钟 · 🌊 ${h ? h.flows : 0} 次心流 · +${h ? h.xp : 0} 经验`}</summary>
              <ul className="record-list">
                {list.map((r, i) => <RecLi key={i} r={r} n={nums[i]} />)}
              </ul>
            </details>
          );
        })}
      </div>
      <div className="data-row">
        <button className="btn ghost small" id="exportJsonBtn" onClick={exportJson}>⬇ 导出 JSON</button>
        <button className="btn ghost small" id="importJsonBtn" onClick={() => fileRef.current?.click()}>⬆ 导入 JSON</button>
        <button className="btn ghost small" id="exportBtn" onClick={exportCsv}>⬇ 导出 CSV</button>
        <button className="btn ghost small" id="undoImportBtn" hidden={!canUndo} onClick={undoImport}>↩ 撤销上次导入</button>
        <input type="file" id="importFile" accept=".json,application/json" hidden ref={fileRef}
          onChange={() => { const f = fileRef.current?.files?.[0]; if (fileRef.current) fileRef.current.value = ''; if (f) importJson(f); }} />
      </div>
      <div className="data-status">
        {(days ? `数据库里存有 ${days} 天的记录。` : '') + (game.lastExport ? `上次导出：${dateKeyOf(game.lastExport)} ${fmtClock(game.lastExport)}` : '还没有导出过备份')}
      </div>
    </section>
  );
}

export default memo(RecordsPanel);
