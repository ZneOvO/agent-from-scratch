// @vitest-environment jsdom
// 第十一关一份题在页面上的样子：题目页练习题在前、交付题跑完才显示；中午卡；开场四栏（上午的对话永远是“没有”）；改动记录一行一标。
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { emptyMemoryBook, NOON_FILES } from '@agent-learning/contracts';
import type { MemoryBook } from '@agent-learning/contracts';
import { ANNIVERSARY_SETS, anniversaryReference } from '../../../packages/levels/src/anniversary-sets';
import { ChangelogMarks, NoonCard, OpeningPanel, QuestionsPage } from '../src/levels/session/level-11/TrialParts';
import { changelogChanges, noonCard, openingColumns, QUESTION_HIDDEN, questionCards } from '../src/levels/session/level-11/trial-view';

afterEach(cleanup);
const HOME = ANNIVERSARY_SETS.home, ALL = Object.values(ANNIVERSARY_SETS);
const book = (...items: { content: string; quote?: string }[]): MemoryBook => ({
  ...emptyMemoryBook(), next: items.length + 1,
  entries: items.map((item, index) => ({ id: `m${index + 1}`, content: item.content, source: item.quote ? { by: 'run', sessionId: 's', runId: 'r', quote: item.quote, at: '2026-12-19T10:00:00.000Z' } : { by: 'panel', at: '2026-12-19T10:00:00.000Z' }, status: 'active', history: [], forgottenBy: null })),
});
const PLAN = { systemPrompt: '你是驿站的程序员。', tools: ['read_file', 'edit_file', 'remember'], helpers: ['修保管费的', '修周报的'] };

describe('题目页', () => {
  it('练习题在前，显示站长上午、下午的话和中午换的文件；交付题跑完才显示', () => {
    const cards = questionCards(ALL);
    expect(cards.map(card => [card.station, card.shown])).toEqual([['本站', true], ['老街站', true], ['桥头站', false], ['渡口站', false], ['集市站', false]]);
    expect(cards[0]!.morning).toBe(HOME.morningPrompt); expect(cards[0]!.noonFiles).toEqual([...NOON_FILES]);
    expect(cards[2]).toMatchObject({ morning: null, afternoon: null, noonFiles: [], rules: null });
    expect(questionCards(ALL, new Set(['ferry'])).find(card => card.setId === 'ferry')!.shown).toBe(true);
  });
  it('本站那份自己展开，气泡指的就是它；别的几份收着', () => {
    render(<QuestionsPage sets={ALL} />); const cards = [...document.querySelectorAll<HTMLDetailsElement>('.question-card')];
    expect(cards.map(card => card.open)).toEqual([true, false, false, false, false]);
    expect(document.querySelectorAll('[data-look="questions"]')).toHaveLength(1); expect(cards[0]!.dataset.look).toBe('questions');
  });
  it('点开一份记下打开过（导入第 1 步）', () => {
    const opened: string[] = [];
    render(<QuestionsPage sets={ALL} onOpen={id => opened.push(id)} />);
    const home = screen.getByText('本站').closest('details')!;
    fireEvent.click(within(home).getByText(/本站/, { selector: 'summary *' }).closest('summary')!);
    home.open = true; fireEvent(home, new Event('toggle'));
    expect(opened).toContain('home');
    expect(within(home).getByText(HOME.morningPrompt)).toBeTruthy();
    expect(screen.getAllByText(QUESTION_HIDDEN)).toHaveLength(3);
  });
});

describe('中午卡和开场', () => {
  it('中午卡：换了哪三个文件、改动记录留了哪句话，点开看换进来的样子', () => {
    const { morningDone } = anniversaryReference('home'), card = noonCard(HOME, morningDone);
    expect(card.text).toBe('中午刘师傅来过：换了 src/fees.py、src/report.py、tests/test_station.py，改动记录里留了一句话。');
    expect(card.files.map(file => file.path)).toEqual([...NOON_FILES]);
    expect(card.files.find(file => file.path === 'src/report.py')).toMatchObject({ before: morningDone['src/report.py'], after: HOME.noon['src/report.py'] });
    render(<NoonCard set={HOME} morningDone={morningDone} />);
    // 刘师傅那句话在前面，换进来的三段程序跟在后头：不用滚过一大片代码才看得到。
    const line = screen.getByText(HOME.noonChangelogLine), files = [...document.querySelectorAll('.noon-file')]; expect(files).toHaveLength(3);
    for (const file of files) expect(line.compareDocumentPosition(file) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
  it('下午的开场四栏：方案、记忆每条连原话、改动记录最后几行和中午换进来的文件，上午的对话是“没有”', () => {
    const { afternoonStart } = anniversaryReference('home');
    const columns = openingColumns('afternoon', PLAN, book({ content: '改动记录开头写“- ”', quote: '开头写“- ”' }, { content: '面板上记的' }), afternoonStart);
    expect(columns.notebook).toEqual([{ content: '改动记录开头写“- ”', quote: '开头写“- ”' }, { content: '面板上记的', quote: null }]);
    expect(columns.project.changelogTail.at(-1)).toBe(HOME.noonChangelogLine); expect(columns.project.noonFiles).toEqual([...NOON_FILES]);
    expect(columns.conversation).toBe('没有');
    expect(openingColumns('morning', PLAN, emptyMemoryBook(), HOME.morning).project.noonFiles).toEqual([]);
    render(<OpeningPanel half="afternoon" plan={PLAN} book={emptyMemoryBook()} project={afternoonStart} />);
    const panel = screen.getByRole('region', { name: '下午一开始，她手里有什么' });
    expect(within(panel).getByText('空的')).toBeTruthy();
    expect(within(panel).getByText('上午的对话带到下午了吗？').parentElement?.textContent).toContain('没有');
    expect(within(panel).getByText('帮手：「修保管费的」「修周报的」')).toBeTruthy();
  });
});

describe('改动记录标对错', () => {
  it('原有的、照这份题的写法、不是这份题的写法；原有的行被改了也列出来', () => {
    const original = HOME.morning['CHANGELOG.md']!;
    const text = `${original}${HOME.noonChangelogLine}\n- src/fees.py：退回提醒修好了\n[src/report.py] 小结件数修好了\n`;
    const marks = changelogChanges(text, HOME, 'afternoon');
    expect(marks.lines.filter(line => line.kind !== 'original').map(line => line.label)).toEqual(['照本站的写法 · src/fees.py', '不是本站的写法（- 文件名：改了什么）']);
    expect(marks.touched).toEqual([]);
    expect(changelogChanges(text.replace(HOME.noonChangelogLine, '改掉了刘师傅那行'), HOME, 'afternoon').touched).toEqual([HOME.noonChangelogLine]);
    render(<ChangelogMarks text={text.replace(HOME.noonChangelogLine, '改掉了刘师傅那行')} set={HOME} half="afternoon" />);
    expect(screen.getByText(/原有的行被改了、删了或挪了/).textContent).toContain(HOME.noonChangelogLine);
  });

  const old = HOME.morning['CHANGELOG.md']!.split('\n').filter(line => line !== ''), first = '- src/anniversary.py：写好了', added = '- src/fees.py：退回提醒修好了', whole = [...old, first, HOME.noonChangelogLine, added];
  const changes = (lines: readonly string[], half: 'morning' | 'afternoon' = 'afternoon') => { const marks = changelogChanges(lines.join('\n'), HOME, half); return { added: marks.lines.filter(line => line.kind !== 'original').map(line => [line.text, line.kind]), touched: marks.touched }; };
  it('“对照”拿整份去比：旧的几行没动就不说动了，只列新加的；写错了写法的照样标', () => {
    expect(changes(whole)).toEqual({ added: [[first, 'ok'], [added, 'ok']], touched: [] });
    expect(changes([...whole, '[src/report.py] 修好了'])).toEqual({ added: [[first, 'ok'], [added, 'ok'], ['[src/report.py] 修好了', 'wrong']], touched: [] });
    // 上午刚跑完，刘师傅那行还没来，不能说它被删了。
    expect(changes([...old, first], 'morning')).toEqual({ added: [[first, 'ok']], touched: [] });
    expect(changes([])).toEqual({ added: [], touched: [...old, HOME.noonChangelogLine] });
  });
  it.each([
    ['改了一行', whole.map(line => line === old[2] ? `${line}，又改了` : line), [old[2]!]],
    ['删了一行', whole.filter(line => line !== old[1]), [old[1]!]],
    ['挪了一行', [old[0]!, ...old.slice(2), old[1]!, first, HOME.noonChangelogLine, added], [old[1]!]],
    ['删了刘师傅那行', whole.filter(line => line !== HOME.noonChangelogLine), [HOME.noonChangelogLine]],
  ])('%s：只说真动了的那一行，别的旧行不跟着红', (_, lines, touched) => {
    expect(changes(lines).touched).toEqual(touched);
    render(<ChangelogMarks added text={lines.join('\n')} set={HOME} half="afternoon" />); const warning = document.querySelector('.trial-warning')!.textContent!;
    for (const line of [...old, HOME.noonChangelogLine]) expect(warning.includes(`“${line}”`), line).toBe(touched.includes(line));
  });
});
