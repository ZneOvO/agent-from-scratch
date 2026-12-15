// 第五关的交付规则：A、B 两份作品，每份一张练习卷和一张自测卷。公共的检查在 delivery-check.ts。
import { BindingSpecSchema, ToolInvocationSchema, ToolResultSchema, WebpageResultSchema, ArchivedCallSchema, ArchivedRequestSchema } from '@agent-learning/contracts';
import type { SessionSubmissionService } from '@agent-learning/contracts';
import { stableJson } from '../../capabilities/src/schema';
import { parseSessionArtifact, compareSessionArtifacts } from '../../levels/src/session-artifact';
import type { SessionTopic } from '../../levels/src/session-artifact';
import { BUILD_LOOP_URLS } from '../../levels/src/build-loop';
import { normalizeTaskUrl } from '../../levels/src/call-tools';
import { sessionControlDefinition } from '../../levels/src/session-control';
import { contentBytesDigest, createDeliveryCheck } from './delivery-check';
import type { DeliveryCheckOptions, DeliveryRule, WorkInspection } from './delivery-check';

export const sessionControlRule: DeliveryRule = {
  definition: sessionControlDefinition,
  texts: {
    missingRuns: '请给这个会话选好练习卷和自测卷。',
    missingRequest: '找不到做自测卷时发给模型的消息记录。',
    mixedConfiguration: '练习卷和自测卷要用同一个方案、都在第 5 轮做。',
    passed: 'A 和 B 的作品都通过了：固定题答对了，自测卷沿用了练习卷，资料也来自指定教程。',
    notPassed: '作品还有地方不符合要求，看下面每个会话的说明。',
  },
  check(inspection) {
    const { work, final, finalRequest, find, verifiedGroup, inFinalRequest, incomplete, reject, add } = inspection, exerciseRun = inspection.run('exercise'), topic = inspection.topic as SessionTopic;
    if (final.runId === exerciseRun.runId) reject('SESSION_EXERCISE_RUN', '练习卷和自测卷要来自两次不同的运行。');
    const answer = (run: typeof final) => work.history.groups.find(group => group.runId === run.runId && group.callId === run.callId && group.kind === 'answer'), exerciseGroup = answer(exerciseRun), finalGroup = answer(final);
    const request = ArchivedRequestSchema.safeParse(find('request', final.runId, final.callId)?.content);
    if (!exerciseGroup || !finalGroup || !verifiedGroup(exerciseGroup) || !verifiedGroup(finalGroup) || !request.success || stableJson(request.data.request) !== stableJson(finalRequest) || !request.data.groupIds.includes(exerciseGroup.messageGroupId) || !inFinalRequest(exerciseGroup) || !exerciseGroup.messages.some(message => message.role === 'assistant' && message.content === exerciseRun.output)) incomplete('练习卷要先存进会话，做自测卷时再载入给模型。检查“保存会话”和“载入会话”的接线。', ['exerciseRunId']);
    const pages = pagesRead(inspection, request.success ? request.data.groupIds : []), wanted = normalizeTaskUrl(BUILD_LOOP_URLS[topic])!;
    if (!pages.includes(wanted)) {
      if (pages.length) reject('SESSION_SOURCE_RULE', '模型读的是别的网页，要读这个主题指定的教程。', ['sourceUrls']);
      else incomplete('没找到读取指定教程的记录。练习卷那次运行要让模型读教程，并把读到的内容存进会话。', ['sourceUrls']);
    }
    const finished = parseSessionArtifact(final.output, { kind: 'self-test', topic }), exercise = parseSessionArtifact(exerciseRun.output, { kind: 'exercise', topic });
    for (const [kind, parsed] of [['final', finished], ['exercise', exercise]] as const) if (!parsed.ok) add(parsed.diagnostics.map(item => ({ ...item, path: [kind, ...item.path] })));
    if (finished.ok && exercise.ok) add(compareSessionArtifacts(exercise.value, finished.value));
  },
};
/** 做成品时载入过的对话里，真的读成功了哪些网页。 */
function pagesRead({ work, origin, verifiedGroup, inFinalRequest }: WorkInspection, loadedGroupIds: readonly string[]): string[] {
  return work.history.groups.filter(group => group.kind === 'toolBatch' && loadedGroupIds.includes(group.messageGroupId) && verifiedGroup(group) && inFinalRequest(group)).flatMap(group => group.sourceCallIds.flatMap(callId => {
    const data = ArchivedCallSchema.safeParse(work.evidence.find(item => item.envelope.payload.kind === 'call' && item.envelope.payload.callId === callId)?.content);
    if (!data.success) return [];
    const tool = ToolResultSchema.safeParse(data.data.response), raw = data.data.request;
    const binding = BindingSpecSchema.safeParse(raw && typeof raw === 'object' ? Reflect.get(raw, 'binding') : undefined), invocation = ToolInvocationSchema.safeParse(raw && typeof raw === 'object' ? Reflect.get(raw, 'request') : undefined);
    if (!binding.success || binding.data.kind !== 'tool' || binding.data.tool !== 'read_webpage' || binding.data.version !== '1.0.0' || !invocation.success || invocation.data.bindingId !== binding.data.bindingId || !tool.success || tool.data.status !== 'success' || data.data.record.status !== 'completed' || data.data.record.origin !== origin || tool.data.callId !== callId) return [];
    const page = WebpageResultSchema.safeParse(tool.data.value);
    let argumentsValue: unknown; try { argumentsValue = JSON.parse(invocation.data.request.function.arguments); } catch { return []; }
    const requestedUrl = argumentsValue && typeof argumentsValue === 'object' ? Reflect.get(argumentsValue, 'url') : undefined;
    if (!page.success || typeof requestedUrl !== 'string' || normalizeTaskUrl(page.data.requestedUrl) !== normalizeTaskUrl(requestedUrl) || !page.data.title.trim() || !page.data.textContent.trim() || page.data.callId !== callId || contentBytesDigest({ title: page.data.title, textContent: page.data.textContent, blocks: page.data.blocks }) !== page.data.contentDigest || !group.messages.some(message => message.role === 'tool' && message.tool_call_id === tool.data.tool_call_id)) return [];
    return normalizeTaskUrl(requestedUrl) ?? [];
  }));
}
export const createSessionSubmissionService = (options: DeliveryCheckOptions = {}): SessionSubmissionService => createDeliveryCheck(sessionControlRule, options);
