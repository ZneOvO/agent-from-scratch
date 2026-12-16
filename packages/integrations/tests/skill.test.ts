// read_skill 的适配器：照这次运行存下的可用列表读正文。
import { describe, expect, it } from 'vitest';
import { SkillReadResultSchema } from '@agent-learning/contracts';
import type { SkillSnapshot, ToolBinding, ToolInvocation } from '@agent-learning/contracts';
import { READ_SKILL_DECLARATION, READ_SKILL_VERSION, skillDigest } from '../src';
import { ARTICLE_HTML, harness, toolBinding, toolInvocation, wire } from './fixtures';

const SKILLS: SkillSnapshot = [{ name: 'notice-card', description: '把资料写成告示。', body: '\n# 写告示\n\n先读资料，再写三条。\n' }, { name: 'faq-card', description: '把资料写成问答。', body: '# 出问答' }];
const binding: ToolBinding = { bindingId: 'skill', kind: 'tool', tool: 'read_skill', version: READ_SKILL_VERSION, schema: READ_SKILL_DECLARATION.function.parameters };
const invocation = (args: unknown, id = 'tool-1'): ToolInvocation => ({ bindingId: 'skill', request: { id, type: 'function', function: { name: 'read_skill', arguments: typeof args === 'string' ? args : JSON.stringify(args) } } });
function open(skills: SkillSnapshot | null = SKILLS) {
  const h = harness(() => wire(ARTICLE_HTML, { headers: { 'content-type': 'text/html' } }));
  return { h, tools: h.host.forRun('session-1', [h.authorization], skills ? { skills } : undefined).tools };
}

describe('read_skill', () => {
  it('声明：名称、说明和一个必填的 name', () => {
    expect(READ_SKILL_DECLARATION.function).toEqual({ name: 'read_skill', description: '按名称读取一份 Skill 的正文。名称见系统提示里的清单。', parameters: { type: 'object', properties: { name: { type: 'string', description: '清单里的 Skill 名称。' } }, required: ['name'], additionalProperties: false } });
  });
  it('按名称读出正文，带内容摘要，留下一条调用记录；不上网', async () => {
    const { h, tools } = open(), result = await tools.invokeTool(binding, invocation({ name: 'notice-card' }), h.context);
    expect(result.status).toBe('success'); if (result.status !== 'success') throw new Error('fixture failed');
    const value = SkillReadResultSchema.parse(result.value);
    expect(value).toMatchObject({ skill: 'notice-card', description: '把资料写成告示。', body: '# 写告示\n\n先读资料，再写三条。', callId: result.callId });
    expect(value.contentDigest).toBe(skillDigest({ name: 'notice-card', description: '把资料写成告示。', body: '# 写告示\n\n先读资料，再写三条。' })); expect(value.contentDigest).toMatch(/^[0-9a-f]{64}$/);
    expect(h.dispatch).not.toHaveBeenCalled();
    const source = h.host.evidence.forSession('session-1'), record = source.getCallRecords('run-1')[0]!;
    expect(record).toMatchObject({ kind: 'tool', origin: 'test', status: 'completed' }); expect(source.readContent(record.resultRef!)).toEqual(result);
  });
  it('名称两头的空白不算', async () => {
    const { h, tools } = open();
    expect(await tools.invokeTool(binding, invocation({ name: '  faq-card\n' }), h.context)).toMatchObject({ status: 'success', value: { skill: 'faq-card' } });
  });
  it('名称不在清单里：报错并列出可用的名称', async () => {
    const { h, tools } = open(), result = await tools.invokeTool(binding, invocation({ name: 'notice' }), h.context);
    expect(result).toMatchObject({ status: 'error', error: { code: 'SKILL_NOT_FOUND', source: 'environment', message: '没有叫 notice 的 Skill。可用的有：notice-card、faq-card。' } });
  });
  it('可用列表是空的：照实说', async () => {
    const { h, tools } = open([]);
    expect(await tools.invokeTool(binding, invocation({ name: 'notice-card' }), h.context)).toMatchObject({ status: 'error', error: { code: 'SKILL_NOT_FOUND', message: '没有叫 notice-card 的 Skill。可用列表是空的。' } });
  });
  it('模型写的名称太长：回话里只留开头一段', async () => {
    const { h, tools } = open(), result = await tools.invokeTool(binding, invocation({ name: '长'.repeat(500) }), h.context);
    expect(result.status).toBe('error'); if (result.status !== 'error') throw new Error('fixture failed');
    expect(result.error.message).toContain(`${'长'.repeat(64)}…`); expect(result.error.message).not.toContain('长'.repeat(65));
  });
  it('正文读不出来：报错，不编一份', async () => {
    const { h, tools } = open([{ name: 'empty', description: '空的', body: '  ' }, { name: 'long', description: '太长', body: '字'.repeat(3001) }]);
    expect(await tools.invokeTool(binding, invocation({ name: 'empty' }), h.context)).toMatchObject({ status: 'error', error: { code: 'SKILL_UNREADABLE', source: 'environment' } });
    expect(await tools.invokeTool(binding, invocation({ name: 'long' }, 'tool-2'), h.context)).toMatchObject({ status: 'error', error: { code: 'SKILL_UNREADABLE' } });
  });
  it('重复读同一份：每次都返回正文，各有各的调用记录', async () => {
    const { h, tools } = open();
    const first = await tools.invokeTool(binding, invocation({ name: 'faq-card' }), h.context), second = await tools.invokeTool(binding, invocation({ name: 'faq-card' }, 'tool-2'), h.context);
    expect(first).toMatchObject({ status: 'success', value: { body: '# 出问答' } }); expect(second).toMatchObject({ status: 'success', value: { body: '# 出问答' } });
    expect(second.callId).not.toBe(first.callId); expect(h.host.evidence.forSession('session-1').getCallRecords('run-1')).toHaveLength(2);
  });
  it.each([
    ['{"name":', 'TOOL_ARGUMENTS_JSON'],
    [{}, 'TOOL_DECLARATION_ARGUMENTS'],
    [{ name: 1 }, 'TOOL_DECLARATION_ARGUMENTS'],
    [{ name: 'notice-card', extra: true }, 'TOOL_DECLARATION_ARGUMENTS']
  ] as const)('参数不对 %j：%s', async (args, code) => {
    const { h, tools } = open();
    expect(await tools.invokeTool(binding, invocation(args), h.context)).toMatchObject({ status: 'error', error: { code, source: 'solution' } });
  });
  it('这一关没有可用列表：报配置错误', async () => {
    const { h, tools } = open(null);
    expect(await tools.invokeTool(binding, invocation({ name: 'notice-card' }), h.context)).toMatchObject({ status: 'error', error: { code: 'SKILLS_UNAVAILABLE', source: 'configuration' } });
  });
  it('运行开始时存的是一份副本：之后改列表，这次运行读到的还是原来的', async () => {
    const skills = structuredClone(SKILLS), { h, tools } = open(skills);
    skills[1]!.body = '改过的正文'; skills.shift();
    expect(await tools.invokeTool(binding, invocation({ name: 'notice-card' }), h.context)).toMatchObject({ status: 'success' });
    expect(await tools.invokeTool(binding, invocation({ name: 'faq-card' }, 'tool-2'), h.context)).toMatchObject({ status: 'success', value: { body: '# 出问答' } });
  });
  it('read_webpage 照旧走网页那一路', async () => {
    const { h, tools } = open();
    expect(await tools.invokeTool(toolBinding, toolInvocation(), h.context)).toMatchObject({ status: 'success', value: { title: 'Fixture Python Guide' } });
    expect(h.dispatch).toHaveBeenCalledTimes(1);
  });
});
