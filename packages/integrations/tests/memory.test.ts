// remember、revise、forget 的适配器：核对原话、拦像密码的、照实报存没存上。
import { describe, expect, it } from 'vitest';
import { applyMemoryAction, emptyMemoryBook, type MemoryAccess, type MemoryBook, type MemoryTool, type ToolBinding, type ToolInvocation } from '@agent-learning/contracts';
import { MEMORY_TOOL_DECLARATIONS, MEMORY_TOOL_VERSION } from '../src';
import { ARTICLE_HTML, harness, wire } from './fixtures';

const MESSAGE = '回信有几个习惯，你记一下：开头写“您好”。一封不超过 80 个字。最后一行写“出处：”加资料名。';
const AT = '2026-12-17T14:05:00.000Z';
const binding = (tool: MemoryTool): ToolBinding => ({ bindingId: tool, kind: 'tool', tool, version: MEMORY_TOOL_VERSION, schema: MEMORY_TOOL_DECLARATIONS[tool].function.parameters });
const invocation = (tool: MemoryTool, args: unknown, id = 'tool-1'): ToolInvocation => ({ bindingId: tool, request: { id, type: 'function', function: { name: tool, arguments: typeof args === 'string' ? args : JSON.stringify(args) } } });
/** 一份放在内存里的记忆，和浏览器里那份用同样的规则改。 */
function book(message = MESSAGE, initial: MemoryBook = emptyMemoryBook()) {
  const state = { book: initial, fail: false };
  const access: MemoryAccess = { message, async apply(action) { if (state.fail) throw new Error('QuotaExceededError'); const next = applyMemoryAction(state.book, action); state.book = next.book; return next.outcome; } };
  return { state, access };
}
function open(memory: MemoryAccess | null) {
  const h = harness(() => wire(ARTICLE_HTML, { headers: { 'content-type': 'text/html' } }));
  return { h, tools: h.host.forRun('session-1', [h.authorization], memory ? { memory } : undefined).tools };
}

describe('三个工具的声明', () => {
  it('名称、说明和必填的字符串参数', () => {
    expect(MEMORY_TOOL_DECLARATIONS.remember.function).toMatchObject({ name: 'remember', description: '把站长亲口交代的一条工作习惯记下来。quote 照抄站长的原话。一次回复最多记两条，多的下次回复再记。', parameters: { required: ['content', 'quote'], additionalProperties: false } });
    expect(MEMORY_TOOL_DECLARATIONS.revise.function).toMatchObject({ name: 'revise', parameters: { required: ['id', 'content', 'quote'] } });
    expect(MEMORY_TOOL_DECLARATIONS.forget.function).toMatchObject({ name: 'forget', parameters: { required: ['id', 'quote'] } });
  });
});

describe('remember、revise、forget', () => {
  it('记一条：存进去，带着这次对话、运行和原话；留一条调用记录；不上网', async () => {
    const { state, access } = book(), { h, tools } = open(access);
    const result = await tools.invokeTool(binding('remember'), invocation('remember', { content: '回信开头写“您好”。', quote: '开头写“您好”' }), h.context);
    expect(result).toMatchObject({ status: 'success', value: { memory: 'remember', outcome: 'added', id: 'm1', message: '记好了：m1' } });
    expect(state.book.entries[0]).toMatchObject({ id: 'm1', content: '回信开头写“您好”。', source: { by: 'run', sessionId: 'session-1', runId: 'run-1', quote: '开头写“您好”' } });
    expect(h.dispatch).not.toHaveBeenCalled();
    expect(h.host.evidence.forSession('session-1').getCallRecords('run-1')[0]).toMatchObject({ kind: 'tool', status: 'completed' });
  });
  it('改一条、划一条；同一次运行里接着用', async () => {
    const { state, access } = book('改两条：回信开头先写客人的称呼，再写“您好”。钱的那条不用了。'), { h, tools } = open(access);
    state.book = applyMemoryAction(applyMemoryAction(emptyMemoryBook(), { kind: 'remember', content: '回信开头写“您好”。', source: { by: 'panel', at: AT } }).book, { kind: 'remember', content: '信里别写收不收钱。', source: { by: 'panel', at: AT } }).book;
    expect(await tools.invokeTool(binding('revise'), invocation('revise', { id: 'm1', content: '回信开头先写客人的称呼，再写“您好”。', quote: '回信开头先写客人的称呼' }), h.context)).toMatchObject({ status: 'success', value: { outcome: 'revised', message: '改好了：m1' } });
    expect(await tools.invokeTool(binding('forget'), invocation('forget', { id: ' m2 ', quote: '钱的那条不用了' }, 'tool-2'), h.context)).toMatchObject({ status: 'success', value: { outcome: 'forgotten', message: '划掉了：m2' } });
    expect(state.book.entries.map(entry => [entry.id, entry.status, entry.history.length])).toEqual([['m1', 'active', 1], ['m2', 'forgotten', 0]]);
  });
  it('原话不在站长这条消息里：报错，不记', async () => {
    const { state, access } = book(), { h, tools } = open(access);
    expect(await tools.invokeTool(binding('remember'), invocation('remember', { content: '回信要写得热情。', quote: '回信要写得热情一点' }), h.context)).toMatchObject({ status: 'error', error: { code: 'MEMORY_NOT_QUOTED', source: 'environment', message: '这句不是站长的原话：回信要写得热情一点。只记站长亲口说的。' } });
    expect(state.book.entries).toEqual([]);
  });
  it('像密码或 key：报错，不把它念出来，也不存', async () => {
    const { state, access } = book('记一下：我的 key 是 sk-test-1234567890abcdef'), { h, tools } = open(access);
    const result = await tools.invokeTool(binding('remember'), invocation('remember', { content: '站长的 key', quote: 'sk-test-1234567890abcdef' }), h.context);
    expect(result).toMatchObject({ status: 'error', error: { code: 'MEMORY_CREDENTIAL', message: '这像是密码或 key，不记。' } });
    expect(JSON.stringify(result)).not.toContain('sk-test');
    expect(state.book.entries).toEqual([]);
  });
  it('重复、满了、编号不对：照记忆的规则回话', async () => {
    const { state, access } = book(), { h, tools } = open(access);
    await tools.invokeTool(binding('remember'), invocation('remember', { content: '回信开头写您好', quote: '开头写“您好”' }), h.context);
    expect(await tools.invokeTool(binding('remember'), invocation('remember', { content: '回信开头写您好', quote: '开头写“您好”' }, 'tool-2'), h.context)).toMatchObject({ status: 'success', value: { outcome: 'duplicate', message: '已经记过了：m1' } });
    expect(await tools.invokeTool(binding('forget'), invocation('forget', { id: 'm7', quote: '一封不超过 80 个字' }, 'tool-3'), h.context)).toMatchObject({ status: 'error', error: { code: 'MEMORY_NOT_FOUND', message: '没有这一条：m7。' } });
    for (let index = 2; index <= 20; index += 1) state.book = applyMemoryAction(state.book, { kind: 'remember', content: `习惯第 ${index} 条`, source: { by: 'panel', at: AT } }).book;
    expect(await tools.invokeTool(binding('remember'), invocation('remember', { content: '一封不超过 80 个字', quote: '一封不超过 80 个字' }, 'tool-4'), h.context)).toMatchObject({ status: 'error', error: { code: 'MEMORY_FULL', message: '本子记满了，先划掉不用的。' } });
  });
  it('存不进浏览器：照实报“没存上”，不假装成功', async () => {
    const { state, access } = book(), { h, tools } = open(access); state.fail = true;
    expect(await tools.invokeTool(binding('remember'), invocation('remember', { content: '回信开头写您好', quote: '开头写“您好”' }), h.context)).toMatchObject({ status: 'error', error: { code: 'MEMORY_STORAGE', source: 'environment', message: '没存上：浏览器拒绝了写入。' } });
  });
  it.each([
    ['remember', '{"content":', 'TOOL_ARGUMENTS_JSON'],
    ['remember', { content: '回信开头写您好' }, 'TOOL_DECLARATION_ARGUMENTS'],
    ['forget', { id: 1, quote: '开头写您好' }, 'TOOL_DECLARATION_ARGUMENTS'],
    ['revise', { id: 'm1', content: 'x', quote: '开头写您好', extra: true }, 'TOOL_DECLARATION_ARGUMENTS']
  ] as const)('%s 参数不对 %j：%s', async (tool, args, code) => {
    const { access } = book(), { h, tools } = open(access);
    expect(await tools.invokeTool(binding(tool), invocation(tool, args), h.context)).toMatchObject({ status: 'error', error: { code, source: 'solution' } });
  });
  it('这一关没有记忆：报配置错误', async () => {
    const { h, tools } = open(null);
    expect(await tools.invokeTool(binding('remember'), invocation('remember', { content: '回信开头写您好', quote: '开头写“您好”' }), h.context)).toMatchObject({ status: 'error', error: { code: 'MEMORY_UNAVAILABLE', source: 'configuration' } });
  });
  it('名称和绑定对不上：未注册', async () => {
    const { access } = book(), { h, tools } = open(access);
    expect(await tools.invokeTool({ ...binding('remember'), version: '9.9.9' }, invocation('remember', { content: '回信开头写您好', quote: '开头写“您好”' }), h.context)).toMatchObject({ status: 'error', error: { code: 'TOOL_UNSUPPORTED' } });
  });
});
