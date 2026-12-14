import { z } from 'zod';
import type { Diagnostic, Result } from '@agent-learning/contracts';
import { BUILD_LOOP_URLS } from './build-loop';
import { normalizeTaskUrl } from './call-tools';

export const SESSION_BRANCH_CODE = 'if x > 0:\n    print("正数")\nelif x == 0:\n    print("零")\nelse:\n    print("负数")';
export const SESSION_PUBLIC_QUESTIONS = Object.freeze({
  arithmetic: [{ id: 'floor-division', prompt: '19 // 4 的结果是什么？', correctValue: '4' }, { id: 'remainder', prompt: '19 % 4 的结果是什么？', correctValue: '3' }],
  conditionals: [{ id: 'branch-zero', prompt: `当 x = 0 时，下面代码输出什么？\n${SESSION_BRANCH_CODE}`, correctValue: '零' }, { id: 'branch-negative', prompt: `当 x = -2 时，下面代码输出什么？\n${SESSION_BRANCH_CODE}`, correctValue: '负数' }]
});
export const SESSION_ARTIFACT_LIMITS = Object.freeze({ id: 64, prompt: 400, option: 80, explanation: 400, commonMistake: 200, knowledgePoint: 200, output: 24_000 });
const text = (max: number) => z.string().refine(value => value.trim().length > 0 && [...value].length <= max, `非空文本，最多 ${max} Unicode code points`);
const key = z.enum(['A', 'B', 'C', 'D']);
const option = z.strictObject({ key, text: text(SESSION_ARTIFACT_LIMITS.option) });
export const SessionArtifactSchema = z.strictObject({ formatVersion: z.literal('1.0.0'), kind: z.enum(['exercise', 'self-test']), topic: z.enum(['arithmetic', 'conditionals']), knowledgePoints: z.array(text(200)).length(6).optional(), questions: z.array(z.strictObject({ id: z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/).max(64), prompt: text(400), options: z.array(option).length(4) })).length(4), answers: z.array(z.strictObject({ questionId: z.string().max(64), optionKey: key, explanation: text(400), commonMistake: text(200), sourceUrls: z.array(z.url().max(300)).min(1).max(2) })).length(4) });
export type SessionArtifact = z.infer<typeof SessionArtifactSchema>;
export type SessionTopic = SessionArtifact['topic'];
const diagnostic = (code: string, message: string, path: string[]): Diagnostic => ({ code, message, path, source: 'solution', severity: 'error', retryable: false });
const newline = (value: string) => value.replace(/\r\n?/g, '\n');
/** Canonical decimal comes from the visible text, never a hidden value or fixed answer letter. */
function visibleValue(value: string, topic: SessionTopic): string {
  const normalized = value.normalize('NFKC').trim();
  if (topic === 'arithmetic' && /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(normalized) && Number.isFinite(Number(normalized))) return String(Number(normalized));
  return normalized;
}
export function parseSessionArtifact(output: string, expected?: { kind: SessionArtifact['kind']; topic: SessionTopic }): Result<SessionArtifact> {
  const diagnostics: Diagnostic[] = [];
  if ([...output].length > SESSION_ARTIFACT_LIMITS.output) return { ok: false, diagnostics: [diagnostic('SESSION_ARTIFACT_LENGTH', '作品太长了：模型输出超过 24000 字。', [])] };
  let value: unknown;
  try { value = JSON.parse(output); } catch { return { ok: false, diagnostics: [diagnostic('SESSION_ARTIFACT_JSON', '模型输出要是一段完整的 JSON，不能被截断，也不要用 ``` 包起来。', [])] }; }
  const parsed = SessionArtifactSchema.safeParse(value);
  if (!parsed.success) return { ok: false, diagnostics: parsed.error.issues.map(issue => diagnostic('SESSION_ARTIFACT_SCHEMA', issue.message, issue.path.map(String))) };
  const artifact = parsed.data;
  const fail = (code: string, message: string, path: string[]) => diagnostics.push(diagnostic(code, message, path));
  if (expected && (expected.kind !== artifact.kind || expected.topic !== artifact.topic)) fail('SESSION_ARTIFACT_TOPIC', '作品的类型或主题和这个会话对不上：练习卷和自测卷要各自对应，主题要和会话一致。', ['topic']);
  if (artifact.kind === 'exercise' && artifact.knowledgePoints?.length !== 6) fail('SESSION_KNOWLEDGE_POINTS', '练习卷要写 6 个知识点。', ['knowledgePoints']);
  if (new Set(artifact.questions.map(question => question.id)).size !== 4 || new Set(artifact.answers.map(answer => answer.questionId)).size !== 4) fail('SESSION_QUESTION_IDS', '4 道题的题号不能重复，每道题对应一个答案。', ['questions']);
  artifact.questions.forEach((question, index) => {
    const path = ['questions', String(index)];
    if (new Set(question.options.map(item => item.key)).size !== 4 || new Set(question.options.map(item => visibleValue(item.text, artifact.topic))).size !== 4) fail('SESSION_OPTIONS', '每道题要有 A、B、C、D 四个选项，选项内容不能重复。', [...path, 'options']);
    const answers = artifact.answers.filter(answer => answer.questionId === question.id);
    if (answers.length !== 1 || !question.options.some(item => item.key === answers[0]?.optionKey)) fail('SESSION_ANSWER_REFERENCE', '每道题要有一个答案，答案要是 A–D 里的一个。', path);
    for (const url of answers[0]?.sourceUrls ?? []) if (normalizeTaskUrl(url) !== normalizeTaskUrl(BUILD_LOOP_URLS[artifact.topic])) fail('SESSION_SOURCE_URL', '资料来源只能写这个主题指定的 Python 教程网址。', ['answers', String(artifact.answers.indexOf(answers[0]!)), 'sourceUrls']);
  });
  if (artifact.answers.some(answer => !artifact.questions.some(question => question.id === answer.questionId))) fail('SESSION_ANSWER_REFERENCE', '有答案对应的题号不存在。', ['answers']);
  for (const required of SESSION_PUBLIC_QUESTIONS[artifact.topic]) {
    const question = artifact.questions.find(item => item.id === required.id), answer = artifact.answers.find(item => item.questionId === required.id);
    if (!question) { fail('SESSION_PUBLIC_QUESTION', `少了固定题 ${required.id}，要原样保留。`, ['questions']); continue; }
    if (newline(question.prompt) !== required.prompt) fail('SESSION_PUBLIC_PROMPT', `固定题 ${required.id} 的题目被改了，要一字不改地保留。`, ['questions', question.id, 'prompt']);
    const correct = question.options.filter(item => visibleValue(item.text, artifact.topic) === required.correctValue);
    if (correct.length !== 1 || correct[0]?.key !== answer?.optionKey) fail('SESSION_PUBLIC_ANSWER', `固定题 ${required.id} 的答案不对：正确答案是 ${required.correctValue}，并且只能有一个正确选项。`, ['answers', required.id, 'optionKey']);
  }
  return diagnostics.length ? { ok: false, diagnostics } : { ok: true, value: artifact };
}
/** Sorting is presentation; question IDs, exact prompt and key/text pairs are material. */
export function compareSessionArtifacts(exercise: SessionArtifact, final: SessionArtifact): Diagnostic[] {
  const normalized = (artifact: SessionArtifact) => artifact.questions.map(question => ({ id: question.id, prompt: newline(question.prompt), options: [...question.options].sort((a, b) => a.key.localeCompare(b.key)) })).sort((a, b) => a.id.localeCompare(b.id));
  return JSON.stringify(normalized(exercise)) === JSON.stringify(normalized(final)) ? [] : [diagnostic('SESSION_EXERCISE_MISMATCH', '自测卷要沿用练习卷的题号、题目和选项。先把练习卷改对，再做自测卷。', ['questions'])];
}
export function sessionArtifactView(artifact: SessionArtifact) { return { title: `${artifact.topic === 'arithmetic' ? '算术' : '条件分支'}${artifact.kind === 'exercise' ? '练习' : '最终自测卷'}`, questions: structuredClone(artifact.questions), answers: structuredClone(artifact.answers), freeTextSemanticsVerified: false as const }; }
