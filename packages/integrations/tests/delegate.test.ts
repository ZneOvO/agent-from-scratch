// delegate 的适配器：派活由运行引擎处理，这里只记一次调用，把帮手交回的结果原样交给她。
import { describe, expect, it } from 'vitest';
import { DELEGATE_DECLARATION, DELEGATE_TOOL_VERSION } from '@agent-learning/contracts';
import type { ToolBinding, ToolInvocation } from '@agent-learning/contracts';
import { ARTICLE_HTML, harness, wire } from './fixtures';

const binding: ToolBinding = { bindingId: 'delegate', kind: 'tool', tool: 'delegate', version: DELEGATE_TOOL_VERSION, schema: DELEGATE_DECLARATION.function.parameters };
const invocation = (id = 'tool-1'): ToolInvocation => ({ bindingId: 'delegate', request: { id, type: 'function', function: { name: 'delegate', arguments: JSON.stringify({ helper: '读书的', task: '读第一本意见簿。' }) } } });
const DONE = { 帮手: '读书的', 状态: '办完', 交回: '提到排队的有 4 次。', 用了: { 叫模型: 2, 工具: 1 } };
function open() {
  const h = harness(() => wire(ARTICLE_HTML, { headers: { 'content-type': 'text/html' } }));
  return { h, tools: h.host.forRun('session-1', [h.authorization]).tools };
}

describe('delegate', () => {
  it('运行引擎交来帮手的结果：原样交回，留下一条完成的调用记录；不上网', async () => {
    const { h, tools } = open(), result = await tools.invokeTool(binding, invocation(), { ...h.context, delegation: DONE });
    expect(result).toEqual({ status: 'success', tool_call_id: 'tool-1', callId: result.callId, value: DONE });
    expect(h.dispatch).not.toHaveBeenCalled();
    const source = h.host.evidence.forSession('session-1'), record = source.getCallRecords('run-1')[0]!;
    expect(record).toMatchObject({ kind: 'tool', origin: 'test', status: 'completed', bindingId: 'delegate' }); expect(source.readContent(record.resultRef!)).toEqual(result);
  });
  it('没有运行引擎交来的结果：不是派活的路子，回一条错误，调用没发出去', async () => {
    const { h, tools } = open(), result = await tools.invokeTool(binding, invocation(), h.context);
    expect(result).toMatchObject({ status: 'error', error: { code: 'DELEGATE_NOT_ROUTED', source: 'configuration', message: '派活要由第十关的 Tool Use 交给帮手，不能单独调用。' } });
    expect(h.host.evidence.forSession('session-1').getCallRecords('run-1')[0]).toMatchObject({ status: 'rejected' });
  });
  it('名称或版本对不上：未注册', async () => {
    const { h, tools } = open();
    expect(await tools.invokeTool({ ...binding, version: '2.0.0' }, invocation(), { ...h.context, delegation: DONE })).toMatchObject({ status: 'error', error: { code: 'TOOL_UNSUPPORTED' } });
  });
});
