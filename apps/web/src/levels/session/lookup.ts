// 会话关的随手查：第一关那几条（还用老接线页的关不放“画布怎么用”），加上会话关都用得上的，再加这一关自己的。
import { lookupEntries } from '../canvas/lookup';
import type { LookupEntry } from '../canvas/lookup';
import type { SessionLevelPage } from './page';

export function sessionLookup(service: string, page: Pick<SessionLevelPage, 'generalHelp' | 'format' | 'lookup' | 'canvas'>): readonly LookupEntry[] {
  const common = lookupEntries(service).filter(entry => page.canvas || entry.title !== '画布怎么用').map(entry => entry.title === '电话打不通怎么办' ? { ...entry, text: `${entry.text}这几关里每个 LLM Call 都要连接模型：${page.canvas ? '在“接线”里双击它。' : '在“接线”里点“连接模型”。'}` }
    : !page.canvas && entry.group === '画布和组件' ? { ...entry, group: '组件' as const } : entry);
  return [
    ...common,
    ...page.format ? [{ title: page.format.title, text: page.format.summary.join('') }] : [],
    ...page.lookup ?? [],
    ...page.generalHelp.length ? [{ title: '还是卡住了', text: page.generalHelp.join('') }] : [],
  ];
}
