// “卡住了”、运行设置里怎么叫一张卡：画布的卡上没有编号，同一种有好几张时说它在哪。
import { expect, it } from 'vitest';
import type { SolutionSpec } from '@agent-learning/contracts';
import { rewire, roundSessionSolution } from '../../../../../tests/fixtures/round/loop';
import { contextReference, newSessionCard } from '../../../../../packages/levels/src';
import { gatherModules } from '../../editor/modules';
import { foldSession } from '../../editor/session-canvas/fold';
import { cardNamer, modelNamer } from './card-names';

const five = roundSessionSolution(5), six = contextReference(five, 5);
const namer = (solution: SolutionSpec, collected = true, names = {}) => { const graph = foldSession(solution), name = cardNamer(graph, collected ? gatherModules(graph, []) : [], names); return (id: string) => name(id, graph.nodes.find(node => node.id === id)!.kind); };
const put = (solution: SolutionSpec, ...cards: [string, string][]) => rewire(solution, ({ flow }) => { for (const [id, kind] of cards) flow.nodes.push(newSessionCard(flow, kind, id)); });

it('只有一张的，就叫组件名；起过名字的，用起的名字', () => {
  expect(namer(five)('session-next')).toBe('检查下一任务'); expect(namer(five, true, { 'session-save-tool': '记账' })('session-save-tool')).toBe('记账');
});
it('两张各在一处：说在哪个模块里、还是外面', () => {
  expect(namer(five)('session-save-tool')).toBe('“工具执行”里的保存会话'); expect(namer(five)('session-save-answer')).toBe('“答复处理”里的保存会话'); expect(namer(five)('said')).toBe('外面的更新本轮上下文');
  expect(namer(six)('call')).toBe('外面的 LLM Call'); expect(namer(six)('compact-call')).toBe('“上下文压缩”里的 LLM Call');
});
it('同一层还有两张：说它接在谁后面；前面还空着的也说', () => {
  const name = namer(five); expect(name('got')).toBe('“工具执行”里的更新本轮上下文（接在“Tool Use”后面）'); expect(name('round-append-tool')).toBe('“工具执行”里的更新本轮上下文（接在“读取补充”后面）');
  const more = namer(put(five, ['mine', 'round.append'])); expect(more('said')).toBe('外面的更新本轮上下文（接在“LLM Call”后面）'); expect(more('mine')).toBe('外面的更新本轮上下文（前面还空着）');
});
it('接在模块的口后面的，说那个口、那个模块', () => {
  const two = rewire(put(five, ['mine', 'session.save'], ['also', 'session.save']), ({ to }) => { to('session-save-tool', 'next', 'mine'); to('mine', 'next', 'also'); }), name = namer(two), graph = foldSession(two), groups = gatherModules(graph, []).map(group => group.module === 'tools' ? { ...group, nodeIds: group.nodeIds.filter(id => id !== 'mine' && id !== 'also') } : group), split = cardNamer(graph, groups, {});
  // 都在里面时，后两张前面都是保存会话，分不清，用编号。
  expect([name('session-save-tool'), name('mine'), name('also')]).toEqual(['“工具执行”里的保存会话（接在“更新本轮上下文”后面）', '“工具执行”里的保存会话 1', '“工具执行”里的保存会话 2']); expect(split('mine', 'session.save')).toBe('外面的保存会话（接在“工具执行”后面）'); expect(split('also', 'session.save')).toBe('外面的保存会话（接在“保存会话”后面）');
});
it('实在分不清的，才用编号：同一层两张前面都空着', () => {
  const name = namer(put(five, ['one', 'round.append'], ['two', 'round.append'])); expect([name('one'), name('two')]).toEqual(['外面的更新本轮上下文 1', '外面的更新本轮上下文 2']); expect(name('said')).toBe('外面的更新本轮上下文（接在“LLM Call”后面）');
});
it('一个模块都没收：不说外面，只说接在谁后面', () => { expect(namer(five, false)('got')).toBe('更新本轮上下文（接在“Tool Use”后面）'); });
it('两张 LLM Call：分得清哪张回话、哪张写摘要；只有一张就不用分', () => {
  const name = modelNamer(six, id => namer(six)(id)); expect([name('call'), name('compact-call')]).toEqual(['LLM Call（回话）', 'LLM Call（写摘要）']); expect(modelNamer(five, id => namer(five)(id))('call')).toBe('LLM Call');
  // 没有写摘要的那一串，多出来的一张不能说它写摘要。
  const loose = put(five, ['spare', 'llm.call']); expect(modelNamer(loose, id => namer(loose)(id))('spare')).toBe('外面的 LLM Call（前面还空着）');
  // 写摘要的多拿了一张：再说在哪。
  const three = put(six, ['spare', 'llm.call']), all = modelNamer(three, id => namer(three)(id)); expect([all('call'), all('compact-call'), all('spare')]).toEqual(['LLM Call（回话）', '“上下文压缩”里的 LLM Call', '外面的 LLM Call（前面还空着）']);
});
