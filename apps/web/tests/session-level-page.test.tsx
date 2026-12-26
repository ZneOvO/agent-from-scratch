// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { DraftSchema, SESSION_CURRENT_BUDGET, VERSIONS } from '@agent-learning/contracts';
import { SessionWorkspace } from '../src/levels/session/SessionWorkspace';
import { sessionOutputs } from '../src/levels/session/presentation';
import { sessionTexts } from '../src/levels/session/page';
import type { RoundCopy, SessionLevelPage } from '../src/levels/session/page';
import { levelFivePage } from '../src/levels/session/level-05/page';
import { levelSixPage } from '../src/levels/session/level-06/page';
import { levelElevenPage } from '../src/levels/session/level-11/page';
import { helpText } from '../src/ui/help-text';
import { createBrowserWorkspace } from '../src/WorkspaceApp';
import { sessionPage, sessionSolution, sessionWire } from '../../../tests/fixtures/level05/page';
import { notesDefinition, notesPackage, notesRule } from '../../../tests/fixtures/session-level/notes';

const copy = (title: string): RoundCopy => ({ title, goal: `${title}的目标`, concept: ['为什么'], steps: [`${title}的步骤`], observe: '看什么', help: '提示' });
const notesPage: SessionLevelPage = {
  definition: notesDefinition, number: 6, rounds: { 1: copy('先存'), 2: copy('再读') }, tutorialTopics: {}, generalHelp: ['通用提示'], rewards: ['笔记'],
  canvas: { from: '第五关', shelf: () => ({}), opened: () => [], owns: () => false },
  works: { read: archive => sessionOutputs(archive).map(output => ({ ...output, role: 'note' })), View: ({ value }) => <article>{value.raw}</article> },
};
const closes: (() => Promise<void>)[] = [];
beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  HTMLDialogElement.prototype.showModal = function () { this.open = true; }; HTMLDialogElement.prototype.close = function () { this.open = false; };
});
afterEach(async () => { cleanup(); for (const close of closes.splice(0)) await close(); vi.unstubAllGlobals(); });

it('换一份定义和文字，同一个页面就是另一关：轮数、主题、交什么都跟着变，不出现第五关的说法', async () => {
  const solution = notesDefinition.reference(sessionSolution(2), 2), wire = sessionWire({ steps: [{ text: '一份笔记' }] });
  const page = await sessionPage({ wire, levelId: 'test-notes', extraLevel: { definition: notesDefinition, package: notesPackage, rule: notesRule }, solution });
  const browser = createBrowserWorkspace({ databaseName: crypto.randomUUID() }); closes.push(async () => { await page.close(); await browser.store.close(); });
  const draft = DraftSchema.parse({ storageVersion: VERSIONS.storage, draftId: 'notes', levelId: 'test-notes', levelVersion: VERSIONS.level, solution, revision: 0, baseSnapshotId: null, teachingStateRef: null, updatedAt: new Date().toISOString(), editorState: { view: 'form', selectedNodeId: null, collapsedNodeIds: [], positions: {}, fieldValues: { sessionRound: 2, sessionBudget: 9, budgetPolicy: SESSION_CURRENT_BUDGET }, autoHistoryEnabled: false } });
  const { container } = render(<SessionWorkspace page={notesPage} level={notesDefinition.level} services={{ ...browser, store: page.workspace, sessions: page.backend.sessions }} sessionId="s" initialDraft={draft} controller={page.control} onCompletion={vi.fn()} onNavigation={vi.fn()} preflight={async () => ({ result: { ok: false, diagnostics: [] }, configuration: null })} />);
  const region = screen.getByRole('region', { name: '第六关工作区' }); expect(region.textContent).toContain('第 2 / 2 轮'); expect(region.textContent).toContain('再读的目标'); expect(region.textContent).toContain('第 2 轮的作品要拿去评测');
  fireEvent.click(screen.getByRole('tab', { name: '会话' })); expect(screen.getByRole('heading', { name: '先新建一个会话' })).toBeTruthy();
  fireEvent.click(screen.getAllByRole('button', { name: '新建会话' })[0]!);
  // 只有一个主题，不用选。
  const dialog = screen.getByRole('dialog', { name: '新建会话' }); expect(within(dialog).queryByRole('combobox')).toBeNull();
  fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: '笔记本' } }); fireEvent.click(within(dialog).getByRole('button', { name: /^(新建|创建|保存|确定)/ }));
  // 名字先替他写上主题；已经有同名的，后面加个数。
  expect(await screen.findByRole('button', { name: /笔记本/ })).toBeTruthy(); const names = () => page.control.getSnapshot().sessions.map(session => session.name).sort(), title = notesDefinition.topics[0]!.title;
  for (const expected of [title, `${title} 2`, `${title} 3`]) { fireEvent.click(screen.getAllByRole('button', { name: '新建会话' })[0]!); const made = screen.getByRole('dialog', { name: '新建会话' }); expect((within(made).getByRole('textbox') as HTMLInputElement).value).toBe(expected); fireEvent.click(within(made).getByRole('button', { name: '确定' })); await waitFor(() => expect(names()).toContain(expected)); await waitFor(() => expect(screen.queryByRole('dialog', { name: '新建会话' })).toBeNull()); }
  for (const session of page.control.getSnapshot().sessions) if (session.name !== '笔记本') await act(() => page.control.delete(session.agentSessionId, true)); await act(() => page.control.select(page.control.getSnapshot().sessions[0]!.agentSessionId));
  expect(page.archive().session).toMatchObject({ topic: 'notes', levelId: 'test-notes' });
  await page.runTask(await page.configure(solution, { maxModelCalls: 9, budgetPolicy: SESSION_CURRENT_BUDGET }), '写笔记');
  fireEvent.click(screen.getByRole('tab', { name: '作品与评测' })); expect((await screen.findAllByText('一份笔记')).length).toBeGreaterThan(0);
  // 这一轮只有一种输入：没有补充、下一任务，也没有"自动帮我发送"。
  fireEvent.click(screen.getByRole('tab', { name: '会话' })); expect(screen.queryByText(/自动发出写好的/)).toBeNull();
  for (const text of ['第五关', '第 5', 'A 和 B', '练习卷', '自测卷', '寄信']) expect(container.textContent, text).not.toContain(text);
}, 60_000);

it('第六关说“任务 5”，第五关两份作品分在两个任务里做，只说作品的名字；和引导里的编号一样，不说“第 5 轮”；还没换过来的关照旧说第几轮', () => {
  const words = sessionTexts(levelFivePage);
  expect(words).toMatchObject({
    level: '第五关', progress: 'A 和 B 的进度', passed: '两份作品都通过了', worksLocked: '做完任务 5 才能评测。', nextLevel: '第六关', redo: 'A 和 B 的练习卷和自测卷',
    nextRoundLocked: '做完这个任务，接线也没有问题，才能进入下一个任务。', redoAfterChange: '改了运行设置或模型连接，A 和 B 的练习卷和自测卷都要重做。以前的记录会保留。',
    practiceNote: '前四轮只用来学习，不算成绩。A 和 B 都做完后，到“课程”进入下一轮。', deliveryNote: '做好的练习卷和自测卷要拿去评测。评测只检查已经做好的作品，不会再调用模型。',
    worksIntro: '做好的练习卷和自测卷会显示在这里。评测只检查已经做好的作品，不会再调用模型。', repair: '没改方案的话，只要重做没通过的那个会话。改了方案，A 和 B 的练习卷和自测卷都要重做。',
    choose: '给 A 和 B 各选一份练习卷和一份自测卷。只能选用现在的方案做的作品。', kept: '您通过的方案和两份作品都保存好了。', otherTab: '另一个标签页正在运行第五关的任务，这个页面现在不能操作。等它运行结束，或者把它关掉以后，这个页面会自动跟上。',
    noSession: { title: '先新建 A 和 B 两个会话', body: '每个会话都从空白开始，各自保存自己的对话。切换会话只是换个窗口看，正在进行的运行会照常继续。' },
  });
  expect(JSON.stringify(words)).not.toContain('第 5 轮'); expect(words.staleWorks).toBe('方案改过了，A 和 B 都要用现在的方案重做练习卷和自测卷。以前的记录会保留。');
  expect(sessionTexts(levelSixPage)).toMatchObject({ worksIntro: '任务 5 做好的公告会显示在这里。评测只检查已经做好的作品，不会再调用模型。', worksLocked: '到任务 5 才能评测。', nextLevel: '第七关', redo: '任务 5 ' });
  // 第十一关没有“新建会话”按钮，对话从上面那一行来。
  expect(sessionTexts(levelElevenPage).noSession).toEqual({ title: '还没有对话', body: '点上面的“开上午的对话”，就开一个。点“彩排”，平台自己开。' });
  expect(sessionTexts(levelElevenPage).worksLocked).toMatch(/^到第 \d 轮才能评测。$/);
  expect(helpText.sessionModelCalls.lines.join('')).not.toMatch(/第 5 轮|A 和 B/);
  expect(words.topicTitle('mailing')).toBe('A · 寄信'); expect(words.topicTitle('timetable')).toBe('B · 线路'); expect(words.nameOf('timetable')).toBe('B');
});
