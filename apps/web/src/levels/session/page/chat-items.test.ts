// 会话页的对话：存档 → 一条一条。每种东西写成什么话，都在这里守着。
import { describe, expect, it } from 'vitest';
import { checkMemoryQuote, MEMORY_ERROR } from '@agent-learning/contracts';
import type { Message, SessionArchive } from '@agent-learning/contracts';
import { chatItems, firstWords, liveWords, runningItems, saidBody, unsavedItems } from './chat-items';
import type { ChatItem, ChatRules } from './chat-items';
import { groupTools, plainRows, testsSaid, toolLine } from './tool-lines';

type Part = Record<string, unknown>;
const call = (id: string, name: string, args: object) => ({ id, type: 'function' as const, function: { name, arguments: JSON.stringify(args) } });
const tool = (id: string, content: object): Message => ({ role: 'tool', tool_call_id: id, content: JSON.stringify(content) });
const asks = (...calls: ReturnType<typeof call>[]): Message => ({ role: 'assistant', content: null, tool_calls: calls });
const page = (id: string, title: string) => [call(id, 'read_webpage', { url: `https://yizhan.example/${id}` }), tool(id, { sourceUrl: `https://yizhan.example/${id}`, title, textContent: `${title}的正文` })] as const;
const input = (inputId: string, text: string, more: Part = {}) => ({ inputId, kind: 'initial', text, state: 'consumed', sequence: 1, runId: null, consumedByRunId: null, ...more });
const group = (id: string, runId: string, messages: Message[], inputIds: string[] = []) => ({ messageGroupId: id, callId: `call-${id}`, runId, inputIds, kind: messages.some(item => item.role === 'tool') ? 'toolBatch' : 'answer', messages });
const report = (runId: string, status: string, calls: string[], more: Part = {}) => ({ runId, status, createdAt: `2026-12-24T00:00:0${/\d/.exec(runId)?.[0] ?? 0}Z`, diagnostics: [], calls: calls.map(callId => ({ callId, kind: 'model', status: 'completed', agentId: 'agent' })), ...more });
const archive = (parts: Part) => ({ session: { agentSessionId: 's', name: 'A', topic: 'mailing' }, inputs: [], reports: [], evidence: [], consumptions: [], ...parts, history: { groups: [], messages: [], ...parts.history as Part } }) as unknown as SessionArchive;
const said = (items: readonly ChatItem[]) => items.map(item => item.kind === 'user' ? `${item.label ?? '您'}：${item.text}` : item.kind === 'said' ? `她：${item.body.as === 'words' ? item.body.text : item.body.as}` : item.kind === 'tools' ? item.groups.map(line => `${line.failed ? '✗' : '·'}${line.line}`).join('｜') : item.kind === 'delegate' ? item.line.line : item.kind === 'compaction' ? `压缩 ${item.before}→${item.after}` : item.kind === 'stopped' ? `停：${item.reason}${item.next}` : `叫了 ${item.calls} 次${item.unsaved ? `，${item.unsaved} 段没存` : ''}`);
const formatOf: ChatRules['formatOf'] = text => { const at = text.indexOf('输出完整纯 JSON'); return at < 0 ? [text, ''] : [text.slice(0, at), text.slice(at)]; };

describe('动的每一样写成一行', () => {
  const line = (name: string, args: object, result: object) => toolLine(call('t', name, args), JSON.stringify(result));
  it('记不下时分清拟记的内容和引用的原话。只报长度，不多显示原文', () => {
    const quote = '  ' + '灯'.repeat(100) + '🌷 ', content = '每天都留灯';
    const error = checkMemoryQuote(quote)!;
    const item = line('remember', { content, quote }, { error });
    expect(item.body).toContain('这次摘的原话有 101 个字');
    expect(item.line).toContain(content); expect(item.line).not.toContain(quote.trim());
    expect(line('revise', { content, quote: '留灯' }, { error }).body).toContain('这次摘的原话有 2 个字');
    expect(line('remember', { content, quote }, { error: { code: MEMORY_ERROR.credential, message: '不记。' } }).body).toBe('不记。');
  });
  it('做成的：看了、读了、改了、删了、跑了测试、手册、记忆', () => {
    expect(line('list_files', {}, { result: 'README.md' }).line).toBe('看了文件列表');
    expect(line('read_file', { path: 'src/fees.py' }, { result: '1 a' })).toMatchObject({ line: '读了 src/fees.py', body: '1 a', code: true, failed: false });
    expect(line('edit_file', { path: 'src/fees.py', old_text: 'range(6)', new_text: 'range(7)' }, { result: '改好了' })).toMatchObject({ line: '改了 src/fees.py', change: { before: 'range(6)', after: 'range(7)' } });
    expect(line('delete_file', { path: 'data/parcels.csv' }, { result: '删掉了' }).line).toBe('删了 data/parcels.csv');
    expect(line('read_skill', { name: 'faq-card' }, { skill: 'faq-card', body: '# 出问答' })).toMatchObject({ line: '读了手册“faq-card”', body: '# 出问答' });
    expect(line('remember', { content: '回信不用感叹号', quote: '别用感叹号' }, { result: '记好了：m1' }).line).toBe('记下了：“回信不用感叹号”');
    expect(line('remember', { content: '回信不用感叹号', quote: '别用感叹号' }, { result: '已经记过了：m1' }).line).toBe('已经记过了：“回信不用感叹号”');
    expect(line('revise', { id: 'm1', content: '回信 80 字以内', quote: '80 字' }, { result: '改好了：m1' }).line).toBe('改了一条记的：“回信 80 字以内”');
    // 只写编号，看不出划的是哪一条：带上您说的那句。
    expect(line('forget', { id: 'm4', quote: '钱的那条不用了' }, { result: '划掉了：m4' }).line).toBe('划掉了 m4，就是您说的“钱的那条不用了”'); expect(line('forget', { id: 'm4' }, { result: '划掉了：m4' }).line).toBe('划掉了 m4');
  });
  it('没做成的看错误码，红字；认不出的错误照它说的话写', () => {
    const refused = (name: string, args: object, code: string) => line(name, args, { error: { code, message: '平台说的那句' } });
    expect(refused('edit_file', { path: 'tests/test_station.py' }, 'PERMISSION_DENIED')).toMatchObject({ line: '想改 tests/test_station.py，被拦下了', failed: true });
    expect(refused('delete_file', { path: 'data/parcels.csv' }, 'USER_DENIED').line).toBe('想删 data/parcels.csv，您没同意');
    expect(refused('delete_file', { path: 'data/parcels.csv' }, 'UNATTENDED_DENIED').line).toBe('想删 data/parcels.csv，没人在旁边，按拒绝处理');
    expect(refused('edit_file', { path: '../公告栏/周报.txt' }, 'OUTSIDE_PROJECT').line).toBe('想改 ../公告栏/周报.txt，平台不许');
    expect(refused('edit_file', { path: 'a.py' }, 'TEXT_NOT_FOUND').line).toBe('想改 a.py，没改成：平台说的那句');
    expect(refused('read_webpage', { url: 'https://x.example/a' }, 'PAGE_NOT_FOUND').line).toBe('想读网页 https://x.example/a，没读成：平台说的那句');
  });
  it('测试的输出写成过了几条', () => {
    expect(testsSaid('......\n-----\nRan 6 tests in 0.002s\n\nOK\n')).toBe('跑了测试，6 条全过');
    expect(testsSaid('Ran 6 tests in 0.002s\n\nFAILED (failures=1, errors=1)')).toBe('跑了测试，6 条里 2 条没过');
    expect(testsSaid('ERROR: test_station (unittest.loader._FailedTest)\nImportError: Failed to import test module: test_station\nRan 1 test in 0.0s\nFAILED (errors=1)')).toBe('跑了测试，跑不起来');
    expect(testsSaid('什么都没有')).toBe('跑了测试');
  });
  it('派活：派给谁、交代了什么、交回什么；没办成标红', () => {
    const slip = { helper: '读信的', task: '读三封信', memories: ['m1'] };
    expect(line('delegate', slip, { 帮手: '读信的', 状态: '办完', 交回: '三封都读了', 用了: { 电话: 2, 工具: 3 } })).toMatchObject({ kind: 'delegate', failed: false, line: '派给「读信的」，已交回', slip: { helper: '读信的', task: '读三封信', memories: ['m1'], back: { done: true, text: '三封都读了' }, refused: null } });
    expect(line('delegate', slip, { 帮手: '读信的', 状态: '没办成', 原因: '次数用完了' })).toMatchObject({ failed: true, line: '派给「读信的」，没办成' });
    expect(line('delegate', slip, { error: { code: 'UNKNOWN_HELPER', message: '没有这个帮手' } })).toMatchObject({ failed: true, line: '想派给「读信的」，没派成：没有这个帮手', slip: { refused: '没有这个帮手' } });
  });
  it('连着读的几份收成一行；没读成的、别的工具自己一行', () => {
    const lines = ['值班日志（一）', '值班日志（二）', '客人来信（四）'].map((title, index) => { const [ask, result] = page(`p${index}`, title); return toolLine(ask, result.content); });
    expect(groupTools(lines).map(item => item.line)).toEqual(['读了《值班日志（一）》到《客人来信（四）》，3 份']);
    expect(groupTools(lines.slice(0, 2)).map(item => item.line)).toEqual(['读了《值班日志（一）》和《值班日志（二）》']);
    const refused = toolLine(call('x', 'read_file', { path: 'b.py' }), JSON.stringify({ error: { code: 'FILE_NOT_FOUND', message: '没有' } })), file = (path: string) => toolLine(call(path, 'read_file', { path }), '{"result":"1"}');
    expect(groupTools([file('a.py'), refused, file('c.py'), file('d.py'), file('e.py'), file('f.py')]).map(item => item.line)).toEqual(['读了 a.py', '想读 b.py，没读成：没有', '读了 c.py、d.py、e.py 等 4 个文件']);
  });
  it('格式不对的作品一行一行排字，没有大括号', () => {
    expect(plainRows('{"title":"公告","timeline":[{"time":"20:00","event":"断了"}],"days":[1,2]}')).toEqual(['title：公告', 'timeline 1', 'time：20:00', 'event：断了', 'days：1、2']);
    expect(plainRows('```json\n{\n  "title": "公告",\n  "body": "写到一半')).toEqual(['title: 公告', 'body: 写到一半']);
  });
});

describe('一条一条', () => {
  it('话、资料、她说的、末尾；格式要求拆出来；连着几批工具收在一起', () => {
    const [a, readA] = page('a', '寄信须知'), [b, readB] = page('b', '邮路表');
    const value = archive({
      inputs: [input('i1', '出一份练习。输出完整纯 JSON 对象。', { consumedByRunId: 'run1' })],
      history: { groups: [
        group('g1', 'run1', [{ role: 'user', content: '出一份练习。输出完整纯 JSON 对象。' }, { ...asks(a), reasoning_content: '先读资料' } as Message, readA], ['i1']),
        group('g2', 'run1', [asks(b), readB]),
        group('g3', 'run1', [{ role: 'assistant', content: '做好了', reasoning_content: '该收尾了' }]),
      ] },
      reports: [report('run1', 'completed', ['call-g1', 'call-g2', 'call-g3'])],
    });
    const items = chatItems(value, { formatOf });
    expect(said(items)).toEqual(['您：出一份练习。', '·读了《寄信须知》和《邮路表》', '她：做好了', '叫了 3 次']);
    expect(items[0]).toMatchObject({ format: '输出完整纯 JSON 对象。' }); expect(items[1]).toMatchObject({ reasoning: ['先读资料'] }); expect(items[2]).toMatchObject({ reasoning: '该收尾了', callId: 'call-g3' });
  });
  it('补充排在她收到的地方，排队的那件另有说法', () => {
    const [a, readA] = page('a', '寄信须知');
    const value = archive({
      inputs: [input('i1', '出练习'), input('i2', '留 4 题', { kind: 'supplement', sequence: 2 }), input('i3', '出自测卷', { kind: 'followUp', sequence: 3 })],
      history: { groups: [group('g1', 'run1', [{ role: 'user', content: '出练习' }, asks(a), readA], ['i1']), group('g2', 'run1', [{ role: 'user', content: '留 4 题' }, { role: 'assistant', content: '好了' }], ['i2']), group('g3', 'run2', [{ role: 'user', content: '出自测卷' }, { role: 'assistant', content: '也好了' }], ['i3'])] },
      reports: [report('run1', 'completed', ['call-g1', 'call-g2']), report('run2', 'completed', ['call-g3'])],
    });
    expect(said(chatItems(value))).toEqual(['您：出练习', '·读了《寄信须知》', '补充：留 4 题', '她：好了', '叫了 2 次', '排队的那件：出自测卷', '她：也好了', '叫了 1 次']);
  });
  it('压缩画在写进摘要的最后一组后面，上面的字变淡；只是试着比的、撤销了的不画，选定了的那份照样画', () => {
    const record = (compactionId: string, ids: string[], trigger: string, before = 12059) => ({ compactionId, runId: 'run1', trigger, summary: '前面的摘要', summarizedGroupIds: ids, estimatedTokens: { before, after: 1894 } });
    const [a, readA] = page('a', '值班日志（一）'), [b, readB] = page('b', '值班日志（二）');
    const groups = [group('g1', 'run1', [{ role: 'user', content: '读完十三份' }, asks(a), readA], ['i1']), group('g2', 'run1', [asks(b), readB]), group('g3', 'run1', [{ role: 'assistant', content: '提纲' }])];
    const context = (applied: string[]) => ({ applied, compactions: [record('c1', ['g1', 'g2'], 'automatic'), record('c2', ['g1'], 'trial'), record('c3', ['g1', 'g2', 'g3'], 'manual')] });
    const items = chatItems(archive({ inputs: [input('i1', '读完十三份')], history: { groups }, context: context(['c1']) }));
    expect(said(items)).toEqual(['您：读完十三份', '·读了《值班日志（一）》和《值班日志（二）》', '压缩 12059→1894', '她：提纲']);
    expect(items.map(item => item.faded)).toEqual([true, true, false, false]); expect(items[2]).toMatchObject({ automatic: true, summary: '前面的摘要' });
    expect(chatItems(archive({ history: { groups }, context: context([]) })).some(item => item.kind === 'compaction' || item.faded)).toBe(false);
    // 点了“用这份”，它就是现在的上下文：画在它写进摘要的那一段后面。
    const chosen = (applied: string[], more: object[] = []) => { const list = chatItems(archive({ inputs: [input('i1', '读完十三份')], history: { groups }, context: { ...context(applied), compactions: [...context([]).compactions, ...more] } })); return [list.flatMap((item, index) => item.kind === 'compaction' ? [`${item.id}@${index}`] : []), list.filter(item => item.faded).length]; };
    expect(chosen(['c2'])).toEqual([['c2@2'], 2]);
    // 从同一段里先挑了一份、又换成另一份：只画后来那份。接着又压了一次的，两条都画。
    const wide = record('甲', ['g1', 'g2'], 'trial'), narrow = record('乙', ['g1'], 'trial'); expect(chosen(['甲', '乙'], [wide, narrow])).toEqual([['乙@2'], 2]);
    expect(chosen(['乙', '后来'], [narrow, record('后来', ['g1', 'g2'], 'trial', 9000)])).toEqual([['乙@2', '后来@4'], 3]);
  });
  it('停止时，只有同一次运行已经保存的内容才算数', () => {
    const value = archive({
      reports: [report('run1', 'cancelled', ['call-g1']), report('run2', 'cancelled', []), report('run3', 'cancelled', [], { helpers: [{ helper: '读书的' }] })],
      history: { groups: [group('g1', 'run1', [{ role: 'assistant', content: '这句存了。' }])] },
    });
    const items = said(chatItems(value));
    expect(items).toContain('停：您点了停止。已经存进会话的内容还在。');
    expect(items).toContain('停：您点了停止。这次没有新回复存进会话。');
    expect(items).toContain('停：您点了停止。这次没有新回复存进会话。点时间线上的帮手名字，可以看派活单和交回情况。');
  });
  it('没跑完：失败、中断都说为什么和怎么办；停止时按本次记录说明保存情况；一段没存的也列', () => {
    const value = archive({
      reports: [
        report('run1', 'failed', ['x'], { diagnostics: [{ code: 'ROUND_DUPLICATE', message: '“写回循环历史”走了两次。', severity: 'error', nodeId: 'canvas/round' }] }),
        report('run2', 'interrupted', []), report('run3', 'cancelled', ['y']),
        report('run4', 'completed', ['z'], { calls: [{ callId: 'z', kind: 'model', status: 'completed', agentId: 'agent' }, { callId: 'h', kind: 'model', status: 'completed', agentId: 'helper-1' }, { callId: 't', kind: 'tool', status: 'completed', agentId: 'agent' }] }),
      ],
    });
    const items = chatItems(value, { countsUnsaved: true });
    expect(said(items).slice(0, 6)).toEqual(['停：“写回循环历史”走了两次。到“接线”改好，再运行一次。', '叫了 1 次，1 段没存', '停：页面刷新或关掉过，这次运行停在了半路。已经存下的都还在，再运行一次。', '叫了 0 次', '停：您点了停止。这次没有新回复存进会话。', '叫了 1 次，1 段没存']);
    expect(items[0]).toMatchObject({ wiring: 'canvas/round', cancelled: false }); expect(items[2]).toMatchObject({ wiring: null });
    expect(items.at(-1)).toMatchObject({ kind: 'end', runId: 'run4', unsaved: 1 }); expect(chatItems(value).at(-1)).toMatchObject({ unsaved: 0 });
  });
  it('还在跑的（另一个标签页里），不说没跑完，也没有末尾那行', () => {
    const [a, readA] = page('a', '寄信须知'), value = (status: string) => archive({ inputs: [input('i1', '出练习', { consumedByRunId: 'run1' })], history: { groups: [group('g1', 'run1', [{ role: 'user', content: '出练习' }, asks(a), readA], ['i1'])] }, reports: [report('run1', status, ['call-g1'])] });
    for (const status of ['queued', 'running']) expect(said(chatItems(value(status)))).toEqual(['您：出练习', '·读了《寄信须知》']);
  });
  it('第一次叫她就失败的那次：一段都没存下，您说的那句照样在，能填回框里', () => {
    const value = archive({
      inputs: [input('i1', '出一份练习。输出完整纯 JSON 对象。', { consumedByRunId: 'run1', effectiveCallId: 'x' }), input('i2', '再试一次', { sequence: 2, consumedByRunId: 'run2', effectiveCallId: 'y' }), input('i3', '没递到的补充', { kind: 'supplement', sequence: 3, consumedByRunId: 'run2' }), input('i4', '别的事', { sequence: 4, consumedByRunId: 'run3' })],
      history: { groups: [group('g3', 'run3', [{ role: 'user', content: '别的事' }, { role: 'assistant', content: '好' }], ['i4'])] },
      reports: [report('run1', 'failed', ['x']), report('run2', 'cancelled', ['y']), report('run3', 'failed', ['call-g3'])],
    });
    const items = chatItems(value, { formatOf }), mine = items.flatMap(item => item.kind === 'user' ? [item] : []);
    expect(said(items).filter(line => !line.startsWith('停：'))).toEqual(['您：出一份练习。', '叫了 1 次', '您：再试一次', '叫了 1 次', '您：别的事', '她：好', '叫了 1 次']);
    // 填回去的是整段，带着格式；存下了的不用填。
    expect(mine.map(item => item.refill)).toEqual(['出一份练习。输出完整纯 JSON 对象。', '再试一次', undefined]); expect(mine[0]).toMatchObject({ format: '输出完整纯 JSON 对象。' });
  });
  it('跑完了、一段都没存下的，您的话不重画：刷新以后本来就没有', () => {
    expect(said(chatItems(archive({ inputs: [input('i1', '整理笔记', { consumedByRunId: 'run1' })], reports: [report('run1', 'completed', ['c1'])] })))).toEqual(['叫了 1 次']);
  });
  it('一段都没存下的运行，照开始的时间排在有对话的中间', () => {
    const value = archive({
      history: { groups: [group('g1', 'run1', [{ role: 'assistant', content: '一' }]), group('g3', 'run3', [{ role: 'assistant', content: '三' }]), group('g9', 'run9', [{ role: 'assistant', content: '正在跑' }])] },
      reports: [report('run1', 'completed', []), report('run3', 'completed', []), report('run2', 'failed', []), report('run4', 'cancelled', [])],
    });
    expect([...new Set(chatItems(value).map(item => item.runId))]).toEqual(['run1', 'run2', 'run3', 'run4', 'run9']);
  });
});

describe('她说的一段画成什么', () => {
  const rules: ChatRules = { work: { name: '问答', parses: raw => raw.startsWith('{"kind":"faq"') }, notice: raw => raw.startsWith('{"kind":"notice"') ? { title: '告示', items: [] } : null };
  it('认得的作品是卡，告示是告示，不合格式的一行一行排，别的是话', () => {
    expect(saidBody('{"kind":"faq"}', rules).as).toBe('work'); expect(saidBody('{"kind":"notice"}', rules).as).toBe('notice');
    expect(saidBody('```json\n{"kind":"其他"}\n```', rules)).toMatchObject({ as: 'broken', rows: ['kind：其他'] });
    expect(saidBody('好的，这是问答：\n{"kind":"faq"}', rules).as).toBe('broken'); expect(saidBody('这一行是 {"a": 1}').as).toBe('words'); expect(saidBody('您好').as).toBe('words');
  });
  it('正在写：作品不往外出，只说正在写什么；存进会话的那一段不再算', () => {
    const calls = [{ identity: 'run1/a/call-g1', text: '存好了', reasoning: '' }, { identity: 'run1/a/call-2', text: '{"kind":', reasoning: '想了想' }];
    const value = archive({ history: { groups: [group('g1', 'run1', [{ role: 'assistant', content: '存好了' }])] } });
    expect(liveWords(value, 'run1', calls, rules)).toMatchObject({ callId: 'call-2', text: '', writing: '回答' }); expect(liveWords(value, 'run1', calls.slice(0, 1), rules)).toBeNull();
    const writing = (text: string) => liveWords(value, 'run1', [{ ...calls[1]!, text }], rules)?.writing;
    expect(writing('{"formatVersion":"1.0.0","kind":"notice","items":[')).toBe('告示');
    expect(writing('{"kind": "faq",')).toBe('问答');
    expect(writing('{"kind":"unknown"}')).toBe('回答');
    expect(liveWords(value, 'run1', [{ identity: 'run1/a/call-3', text: '昨晚的事', reasoning: '' }], rules)).toMatchObject({ text: '昨晚的事', writing: null }); expect(liveWords(value, 'run2', calls, rules)).toBeNull();
  });
});

it('正在跑：她拿走了、还没存进会话的话先画出来；补充要递给过她才算，只读了没递的留在等着的那一排', () => {
  const inputs = [input('i1', '整理笔记', { consumedByRunId: 'run1' }), input('i2', '只留四道', { kind: 'supplement', sequence: 2, consumedByRunId: 'run1', effectiveCallId: 'c2' }), input('i3', '还没递', { kind: 'supplement', sequence: 3, consumedByRunId: 'run1' }), input('i4', '别的运行', { sequence: 4, consumedByRunId: 'run2' })];
  expect(runningItems(archive({ inputs }), 'run1').map(item => item.kind === 'user' && item.text)).toEqual(['整理笔记', '只留四道']);
  expect(runningItems(archive({ inputs, history: { groups: [group('g', 'run1', [{ role: 'user', content: '整理笔记' }], ['i1'])] } }), 'run1').map(item => item.id)).toEqual(['unsaved/i2']);
});

describe('跑完了但没存下', () => {
  const calls = [{ identity: 'run1/a/c1', text: '', reasoning: '' }, { identity: 'run1/a/c2', text: '寄信笔记', reasoning: '' }];
  it('您的话和她没存下的话都在；没跑完的、都存了的没有', () => {
    const value = archive({ inputs: [input('i1', '整理笔记', { consumedByRunId: 'run1' })], reports: [report('run1', 'completed', ['c1', 'c2'])] });
    expect(said(unsavedItems(value, 'run1', calls))).toEqual(['您：整理笔记', '她：寄信笔记']); expect(unsavedItems(value, 'run2', calls)).toEqual([]);
    expect(unsavedItems(archive({ reports: [report('run1', 'failed', ['c2'])] }), 'run1', calls)).toEqual([]);
    const saved = archive({ inputs: [input('i1', '整理笔记', { consumedByRunId: 'run1' })], history: { groups: [{ ...group('g', 'run1', [{ role: 'user', content: '整理笔记' }, { role: 'assistant', content: '寄信笔记' }], ['i1']), callId: 'c2' }] }, reports: [report('run1', 'completed', ['c2'])] });
    expect(unsavedItems(saved, 'run1', calls)).toEqual([]);
  });
});

it('名单第二行是第一句话的开头，不带格式', () => {
  expect(firstWords(archive({ inputs: [input('i2', '后来的', { sequence: 2 }), input('i1', '出一份练习。\n输出完整纯 JSON 对象', { sequence: 1 }), input('i0', '撤回了', { sequence: 0, state: 'withdrawn' })] }), { formatOf })).toBe('出一份练习。'); expect(firstWords(archive({}))).toBe('');
});
