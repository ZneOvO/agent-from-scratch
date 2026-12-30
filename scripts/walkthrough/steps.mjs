// 协调的人看记录用。
// 走到哪了:       node scripts/walkthrough/steps.mjs <记录放哪>
// 这几步怎么走的: node scripts/walkthrough/steps.mjs <记录放哪> <起> <止>
import fs from 'node:fs';
import path from 'node:path';

const [out, from, to] = process.argv.slice(2), read = file => { const full = path.join(out, file); return fs.existsSync(full) ? fs.readFileSync(full, 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line)) : []; };
const entries = read('log.jsonl');
if (from) {
  for (const entry of entries) {
    if (!entry.step || entry.step < Number(from) || entry.step > Number(to ?? from)) continue;
    if (entry.type === 'thought') console.log(`#${entry.step} ${entry.match ? `【上一步】${entry.match}` : ''}\n   看到：${entry.saw}\n   以为：${entry.mean}\n   打算：${entry.plan}\n   预期：${entry.expect}\n   画面：${entry.frame}`);
    else console.log(`   → ${entry.action} ${(entry.v ?? []).join(' ')}${entry.error ? ` 没成功：${entry.error}` : ''}`);
  }
} else {
  const now = entries.filter(entry => entry.type === 'thought').at(-1), passed = entries.filter(entry => entry.type === 'levelend').map(entry => entry.level);
  console.log(`第 ${now?.step ?? 0} 步，${now ? new Date(now.t).toLocaleTimeString('zh-CN') : ''}；走完第 ${passed.join('、') || '0'} 关；提示过 ${entries.filter(entry => entry.type === 'hint').length} 次；页面报错 ${read('tech.jsonl').filter(entry => entry.kind === 'pageerror').length} 个`);
  if (now) console.log(`看到：${now.saw}\n打算：${now.plan}`);
}
