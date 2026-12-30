// @vitest-environment jsdom
// 第九轮走查第 3、7 条（docs/plans/learner-experience/walk-9-fixes.md 第三节）：评测通过以后写查了哪几样；点“看前后对照”之前就说比的是什么。
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { SessionSubmissionResponse } from '@agent-learning/contracts';
import { sessionLookup } from '../src/levels/session/lookup';
import { sessionTexts } from '../src/levels/session/page';
import { SESSION_PAGES } from '../src/levels/session/pages';
import { READ, at, open, submittedWorks } from './session-open';

const page = (number: number) => SESSION_PAGES.find(item => item.number === number)!;
const texts = (value: unknown): string[] => typeof value === 'string' ? [value] : Array.isArray(value) ? value.flatMap(texts) : value && typeof value === 'object' ? Object.values(value).flatMap(texts) : [];

describe('评测查了哪几样', () => {
  it('第七到第十关交付要用新会话，退回时旧会话只供回看', () => {
    for (const number of [7, 8, 9, 10]) {
      const words = sessionTexts(page(number));
      expect(words.revisit).toBe('回看这次会话');
      expect(words.repair).toContain('新建一个会话，用给定的原文只跑一次');
    }
    for (const number of [5, 6]) expect(sessionTexts(page(number)).revisit).toBe('去这个会话修改');
  });
  it('第五到第十关都写得出，第十一关另有一页，不写', () => {
    expect(SESSION_PAGES.map(item => [item.number, sessionTexts(item).checked?.startsWith('查了这些：') ?? false])).toEqual([[5, true], [6, true], [7, true], [8, true], [9, true], [10, true], [11, false]]);
  });
  it('引导叫人去“随手查”里看的（第五到第七关），那里真的有，和通过以后写的是同一句；第九、十关和任务说明里的是同一句', () => {
    for (const number of [5, 6, 7]) expect(sessionLookup('DeepSeek', page(number)).find(entry => entry.title === page(number).format!.title)!.text, `第 ${number} 关`).toContain(`评测看这些：${page(number).checked}`);
    for (const number of [9, 10]) expect(texts(page(number).rounds), `第 ${number} 关`).toContain(`评测看${page(number).checked}`);
  });
  const result = (status: 'passed' | 'not_passed', b: string[] = []) => ({
    snapshot: { submissionId: status, createdAt: '2026-12-27T00:00:00.000Z', configurationFingerprint: 'f', solution: at(5), works: submittedWorks(status) }, evaluationReport: { status: 'completed', conclusion: status },
    report: { status, works: [{ topic: 'mailing', status: 'passed', diagnostics: [], agentSessionId: 'a' }, { topic: 'timetable', status, diagnostics: b.map(message => ({ code: 'X', message, path: [], source: 'solution', severity: 'error', retryable: false })), agentSessionId: 'b' }] },
  }) as unknown as SessionSubmissionResponse;
  const show = async (given: SessionSubmissionResponse) => { await open(at(5), 5, {}, undefined, { fields: { sessionGuide: { task: 6, looked: [], finished: false } }, results: [given] }); fireEvent.click(screen.getByRole('tab', { name: '作品与评测' })); return screen.getByRole('region', { name: '作品评测结果' }); };
  it('两份都通过：写在两个“通过”下面，只写一次', async () => {
    const lines = [...(await show(result('passed'))).children].map(item => item.textContent!); expect(lines.slice(0, 4)).toEqual(['两份作品都通过了', 'A · 寄信：通过', 'B · 线路：通过', `查了这些：${page(5).checked}`]); expect(lines.filter(line => line.includes('查了这些'))).toHaveLength(1);
  }, 20_000);
  it('有一份没通过：照旧只写没过的那几条', async () => {
    const said = (await show(result('not_passed', ['练习卷要写 6 个知识点。']))).textContent!; expect(said).toContain('练习卷要写 6 个知识点。'); expect(said).toContain('没改方案的话，只要重做没通过的那个会话。'); expect(said).not.toContain('查了这些');
  }, 20_000);
});

describe('点“看前后对照”之前就说比的是什么', () => {
  it('只在比递给她的东西的那几关写：第五到第八关', () => {
    expect(SESSION_PAGES.map(item => [item.number, sessionTexts(item).compareNote])).toEqual([[5, '比的是递给她的东西'], [6, '比的是递给她的东西'], [7, '比的是递给她的东西'], [8, '比的是递给她的东西'], [9, null], [10, null], [11, null]]);
  });
  it('第五关任务 3 做完：小字跟在按钮后面', async () => {
    const { run, write, ended } = await open(at(3), 3, { steps: [READ, { text: '一份速查版' }] }, undefined, { fields: { sessionGuide: { task: 3, looked: ['requests'], finished: false } } });
    write('整理一份速查版'); await run(); await ended(1); await act(async () => undefined);
    const dialog = await waitFor(() => screen.getByRole('dialog', { name: '任务 3 完成' }), { timeout: 8000 }), button = within(dialog).getByRole('button', { name: '看前后对照' }); expect(button.nextElementSibling?.textContent).toBe('比的是递给她的东西');
  }, 20_000);
});
