// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { DisplayEventSchema } from '@agent-learning/contracts';
import { MarkdownText, ModelReply, ModelCalls, modelCallTexts, safeReadingUrl } from '../src/components/ModelReply';
import { JsonInspector, RawText } from '../src/components/ReadContent';
afterEach(cleanup);
const source = '# 标题\n\n**粗体**、*斜体*、`a < b`\n\n- 第一项\n- 第二项\n\n> 引用\n\n```python\n  print("中文")\n    next()\n```\n\n| 名称 | 值 |\n| --- | --- |\n| A | 1 |\n\n[官网](https://example.com/path?q=1)';
it('parses block syntax and preserves code whitespace; inline context has no blocks', () => {
 const { container, rerender } = render(<MarkdownText text={source} />);
 expect(screen.getByRole('heading').textContent).toBe('标题'); expect(container.querySelector('strong')?.textContent).toBe('粗体'); expect(container.querySelector('blockquote')).not.toBeNull(); expect(container.querySelectorAll('li')).toHaveLength(2); expect(container.querySelector('table')).not.toBeNull(); expect(container.querySelector('pre code')?.textContent).toBe('  print("中文")\n    next()\n'); expect(container.querySelector('pre code')?.className).toBe('language-python');
 expect(screen.getByRole('link').getAttribute('rel')).toBe('noopener noreferrer');
 rerender(<MarkdownText text={'**选项** `x = 2`\n\n后一段'} mode="inline" />); expect(container.querySelector('p,div,h1,pre')).toBeNull(); expect(container.textContent).toContain('后一段');
});
it('她换行，页面就换行：段里、列表里、引用里都一样；列表、表格、代码块照旧，空一行还是分段', () => {
 const lines = (text: string, mode: 'block' | 'inline' = 'block') => { const { container } = render(<MarkdownText text={text} mode={mode} />); return container.querySelector('.model-markdown')!; };
 const quick = lines('寄信速查\n\n平信最重 → 20 克\n超过 60 克 → 按包裹寄\n**交信** → 早上七点到傍晚五点\n\n依据：笔记。');
 expect([...quick.querySelectorAll('p')].map(p => p.querySelectorAll('br').length)).toEqual([0, 2, 0]); expect(quick.querySelectorAll('p')[1]!.innerHTML.replaceAll('\n', '')).toBe('平信最重 → 20 克<br>超过 60 克 → 按包裹寄<br><strong>交信</strong> → 早上七点到傍晚五点');
 // 自己写了两个空格的硬换行，不会多出一行。
 expect(lines('一  \n二').querySelectorAll('br')).toHaveLength(1); expect(lines('一\n二', 'inline').querySelectorAll('br')).toHaveLength(1);
 const full = lines('- 第一项\n  接着写\n- 第二项\n\n> 引用\n> 第二句\n\n| 名称 | 值 |\n| --- | --- |\n| A | 1 |\n\n```python\na()\nb()\n```');
 expect(full.querySelectorAll('li')).toHaveLength(2); expect(full.querySelector('li')!.querySelectorAll('br')).toHaveLength(1); expect(full.querySelector('blockquote')!.querySelectorAll('br')).toHaveLength(1);
 expect(full.querySelectorAll('tr')).toHaveLength(2); expect(full.querySelector('table br')).toBeNull(); expect(full.querySelector('pre code')!.textContent).toBe('a()\nb()\n'); expect(full.querySelector('pre br')).toBeNull();
});
it('never executes HTML or loads remote media and rejects unsafe URL schemes', () => {
 const { container } = render(<MarkdownText text={'<script>globalThis.hacked=true</script>\n\n<iframe src="https://attacker.invalid"></iframe>\n\n<img src=x onerror=alert(1)>\n\n[坏](javascript:alert%281%29) ![跟踪](https://attacker.invalid/pixel) [数据](data:text/html,test)'} />);
 expect(container.querySelector('script,iframe,img')).toBeNull(); expect(container.querySelector('[onerror]')).toBeNull(); expect([...container.querySelectorAll('a')].every(a => a.href.startsWith('https://attacker.invalid/'))).toBe(true); expect(container.textContent).toContain('未自动加载');
 for(const url of ['javascript:alert(1)','data:text/html,test','vbscript:evil','//evil.test','https://user:pass@example.com','/relative']) expect(safeReadingUrl(url)).toBeUndefined();
});
it.each(['```python\n  print(', '- partial\n- **bold', '[pending](https://exa', '| A | B |\n|---|'])('partial stream remains readable and final raw copy is exact: %s', text => {
 const writeText=vi.fn().mockResolvedValue(undefined); Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText}});
 const { rerender, container }=render(<ModelReply text={text} streaming />); expect(container.textContent?.length).toBeGreaterThan(0);
 const complete=text+'\n\n尾部 😀\r\n'; rerender(<ModelReply text={complete} />); fireEvent.click(screen.getByRole('button',{name:'查看原文'})); fireEvent.click(screen.getByRole('button',{name:'复制原文'})); expect(writeText).toHaveBeenCalledExactlyOnceWith(complete); expect(container.querySelector('pre')?.textContent).toBe(complete);
});
it('keeps model call / activation / run documents separate', () => {
 const events = ['```python\na()', 'second', '\n```'].map((text,i) => DisplayEventSchema.parse({schemaVersion:'1.0.0',eventId:'e'+i,runId:'r',seq:i+1,timestamp:'2026-01-01T00:00:00.000Z',activationId:'a',type:'model.delta',payload:{callId:i===1?'two':'one',delta:{kind:'text',text}}}));
 expect(modelCallTexts(events).map(c=>c.text)).toEqual(['```python\na()\n```','second']); const {container}=render(<ModelCalls events={events} />); expect(container.querySelectorAll('.model-reply')).toHaveLength(2); expect(container.querySelector('pre code')?.textContent).toBe('a()\n'); expect(container.querySelectorAll('.model-reply')[1]?.textContent).toContain('second');
});
it('large JSON is inspected by path without recursive serialization; source untouched', () => {
 const value={snapshot:{leaf:'正文'.repeat(20000),source:{hash:'exact-hash'}},report:{runId:'r'}}; const before=JSON.stringify(value); const stringify=vi.spyOn(JSON,'stringify'); render(<JsonInspector value={value} />); expect(stringify.mock.calls.some(([v])=>v===value)).toBe(false); fireEvent.click(screen.getByRole('button',{name:/snapshot 对象/})); fireEvent.click(screen.getByRole('button',{name:/leaf 文本/})); expect(document.querySelector('pre')?.textContent?.length).toBeLessThanOrEqual(12000); fireEvent.click(screen.getByRole('button',{name:'下一段'})); fireEvent.click(screen.getByRole('button',{name:'返回上一级'})); expect(screen.getByRole('button',{name:/source 对象/})).toBeTruthy(); expect(JSON.stringify(value)).toBe(before);
});
it('paginates a surrogate pair without losing source or copying only a page', () => {
 const text='a'.repeat(11999)+'😀END', writeText=vi.fn().mockResolvedValue(undefined); Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText}}); render(<RawText text={text} />); const first=document.querySelector('pre')!.textContent; fireEvent.click(screen.getByRole('button',{name:'下一段'})); expect(first+document.querySelector('pre')!.textContent).toBe(text); fireEvent.click(screen.getByRole('button',{name:'复制原文'})); expect(writeText).toHaveBeenCalledWith(text);
});

it('artifact block prompts / inline options / explanations use Markdown while raw JSON and keys remain exact', async () => {
 const { SessionArtifact } = await import('../src/levels/session/level-05/Artifact');
 const { artifact } = await import('../../../tests/fixtures/level05/session-artifact');
 const { parseSessionArtifact } = await import('../../../packages/levels/src');
 const { fixtureRunReport } = await import('../../../packages/contracts/fixtures');
 const source=artifact('mailing');source.questions[2]!.prompt='**题干**\n\n```python\n  print(2 + 2)\n```';source.questions[2]!.options[0]!.text='**选项** `4`';source.answers[0]!.explanation='**解释**\n\n- 项目';source.answers[0]!.commonMistake='不要忽略 `缩进`';const raw=JSON.stringify(source), parsed=parseSessionArtifact(raw);expect(parsed.ok).toBe(true);
 const { container }=render(<SessionArtifact value={{raw,session:{schemaVersion:'1.0.0',workspaceId:'w',agentSessionId:'a',levelId:'session-control',name:'会话',topic:'mailing',revision:1,createdAt:fixtureRunReport.createdAt,updatedAt:fixtureRunReport.createdAt},runId:'test-run',callId:'test-call',role:'exercise',fingerprint:'test-fingerprint',origin:'test',report:fixtureRunReport}} />);
 expect(container.querySelector('.questions pre code')?.textContent).toBe('  print(2 + 2)\n');expect(container.querySelector('.questions li strong')?.textContent).toBe('选项');expect(container.querySelector('.questions li p')).toBeNull();expect(container.querySelector('.answers strong')?.textContent).toBe('解释');expect(container.querySelector('.answers code')?.textContent).toBe('缩进');expect(container.querySelector('.raw-text pre')?.textContent).toBe(raw);expect(source.questions[0]!.options[0]!.key).toBe('A');expect(source.answers[0]!.optionKey).toBe('B');
});
it('shows both fixed timetable questions as written and keeps the exact raw bytes', async () => {
 const { SessionArtifact } = await import('../src/levels/session/level-05/Artifact');
 const { artifact } = await import('../../../tests/fixtures/level05/session-artifact');
 const { parseSessionArtifact, SESSION_PUBLIC_QUESTIONS } = await import('../../../packages/levels/src');
 const { fixtureRunReport } = await import('../../../packages/contracts/fixtures');
 const source=artifact('timetable');
 const raw=JSON.stringify(source), parsed=parseSessionArtifact(raw);expect(parsed.ok).toBe(true);
 const writeText=vi.fn().mockResolvedValue(undefined);Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText}});
 const {container}=render(<SessionArtifact value={{raw,session:{schemaVersion:'1.0.0',workspaceId:'w',agentSessionId:'a',levelId:'session-control',name:'会话',topic:'timetable',revision:1,createdAt:fixtureRunReport.createdAt,updatedAt:fixtureRunReport.createdAt},runId:'test-run',callId:'test-call',role:'exercise',fingerprint:'test-fingerprint',origin:'test',report:fixtureRunReport}} />);
 // 固定题现在是一句话，不带代码块。
 expect(container.querySelectorAll('.questions pre code')).toHaveLength(0);
 for (const question of SESSION_PUBLIC_QUESTIONS.timetable) expect(container.querySelector('.questions')?.textContent).toContain(question.prompt);
 fireEvent.click(screen.getByRole('button',{name:'复制原文'}));expect(writeText).toHaveBeenCalledExactlyOnceWith(raw);expect(JSON.stringify(source)).toBe(raw);
});
