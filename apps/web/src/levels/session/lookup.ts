// 会话关的随手查：第一关那几条，加上会话关都用得上的，再加这一关自己的。
import { lookupEntries } from '../canvas/lookup';
import type { LookupEntry } from '../canvas/lookup';
import type { SessionLevelPage } from './page';

export function sessionLookup(service: string, page: Pick<SessionLevelPage, 'generalHelp' | 'format' | 'lookup'>): readonly LookupEntry[] {
  const common = lookupEntries(service).map(entry => entry.title === '电话打不通怎么办' ? { ...entry, text: `${entry.text}这几关里每个 LLM Call 都要连接模型：在“接线”里双击它。` } : entry);
  return [
    ...common,
    ...page.format ? [{ title: page.format.title, text: page.format.summary.join('') }] : [],
    ...page.lookup ?? [],
    ...page.generalHelp.length ? [{ title: '还是卡住了', text: page.generalHelp.join('') }] : [],
  ];
}
