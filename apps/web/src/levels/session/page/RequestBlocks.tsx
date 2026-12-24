// 递给她的一叠消息，一段一段排开（session-page-spec.md 第二节）。“看每次递给她什么”、帮手的消息和“对照”都用它。
import { useMemo } from 'react';
import type { Message } from '@agent-learning/contracts';
import type { SessionChatRules } from '../page';
import { requestBlocks } from '../compare-rows';
import type { RequestBlock } from '../compare-rows';
import { DelegateCard, FormatNote, LongText, SaidView, SourceView, Thoughts, ToolRow } from './ChatParts';
import { saidBody } from './chat-items';
import type { ChatRules } from './chat-items';

export const BLOCK_NAME: Record<RequestBlock['kind'], string> = { system: '系统提示', user: '用户', summary: '摘要', said: '她说的', tool: '工具' };
export function BlockBody({ block, rules, chat }: { block: RequestBlock; rules: ChatRules; chat?: SessionChatRules | undefined }) {
  if (block.kind === 'tool') return block.tool.slip ? <DelegateCard line={block.tool} /> : <ul className="chat-tools"><ToolRow group={{ id: block.id, line: block.tool.line, failed: block.tool.failed, items: [block.tool] }} /></ul>;
  if (block.kind === 'said') return <><Thoughts list={[block.reasoning]} /><SaidView body={saidBody(block.text, rules)} chat={chat} /></>;
  return <><LongText text={block.text} limit={block.kind === 'user' ? 200 : 400} /><FormatNote format={block.format} /></>;
}
export function BlockList({ messages, rules, chat, label }: { messages: readonly Message[]; rules: ChatRules; chat?: SessionChatRules | undefined; label: string }) {
  const blocks = useMemo(() => requestBlocks(messages, rules.formatOf), [messages, rules]);
  return <ol className="request-blocks" aria-label={label}>{blocks.map(block => <li key={block.id} data-kind={block.kind}><strong>{BLOCK_NAME[block.kind]}</strong><div><BlockBody block={block} rules={rules} chat={chat} /><SourceView messages={block.raw} /></div></li>)}</ol>;
}
