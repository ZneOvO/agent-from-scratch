import { SESSION_PUBLIC_QUESTIONS } from '../../../packages/levels/src/session-artifact';
import type { SessionArtifact, SessionTopic } from '../../../packages/levels/src/session-artifact';
import { BUILD_LOOP_URLS } from '../../../packages/levels/src/build-loop';
/** Deterministic test output only. It never claims production origin or actual model semantics. */
export function artifact(topic: SessionTopic, kind: SessionArtifact['kind'] = 'exercise'): SessionArtifact {
  const questions = SESSION_PUBLIC_QUESTIONS[topic].map(item => ({ id: item.id, prompt: item.prompt, options: ['other-1', item.correctValue, 'other-2', 'other-3'].map((text, index) => ({ key: (['A', 'B', 'C', 'D'] as const)[index]!, text })) }));
  questions.push(...['free-one', 'free-two'].map(id => ({ id, prompt: `${topic} 自由练习 ${id}`, options: ['选项一', '选项二', '选项三', '选项四'].map((text, index) => ({ key: (['A', 'B', 'C', 'D'] as const)[index]!, text })) })));
  return { formatVersion: '1.0.0', kind, topic, ...(kind === 'exercise' ? { knowledgePoints: Array.from({ length: 6 }, (_, index) => `知识点 ${index + 1}`) } : {}), questions, answers: questions.map(question => ({ questionId: question.id, optionKey: 'B', explanation: '公开题解释由确定性样本提供；自由题语义不宣称验证。', commonMistake: '注意实际结果与显示选项。', sourceUrls: [BUILD_LOOP_URLS[topic]] })) };
}
