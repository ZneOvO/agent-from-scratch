// 对照：两叠消息一段对一段。
import { describe, expect, it } from 'vitest';
import type { Message } from '@agent-learning/contracts';
import { blockText, comparisonSaid, compareRows, requestBlocks, sentences } from './compare-rows';
import type { Comparison } from './compare-rows';

const system: Message = { role: 'system', content: '您叫小紫。回信用您。' };
const user = (content: string): Message => ({ role: 'user', content }), said = (content: string): Message => ({ role: 'assistant', content });
const ask = (id: string, name: string, args: object, result: object): Message[] => [{ role: 'assistant', content: null, tool_calls: [{ id, type: 'function', function: { name, arguments: JSON.stringify(args) } }] }, { role: 'tool', tool_call_id: id, content: JSON.stringify(result) }];
const read = (id: string, title: string) => ask(id, 'read_webpage', { url: `https://x.example/${title}` }, { sourceUrl: title, title, textContent: '正文' });
const show = (value: Comparison) => value.rows.map(row => row.kind === 'same' ? `一样 ${row.blocks.length}` : row.kind === 'both' ? `两边：${blockText(row.left)}／${blockText(row.right)}` : `${row.kind === 'left' ? '左' : '右'}：${row.line ?? blockText(row.blocks[0]!)}`);
const compare = (before: Message[], after: Message[]) => compareRows(requestBlocks(before), requestBlocks(after));

describe('一段对一段', () => {
  it('一样的收成一行；只有右边有的连着几份资料收成一行；系统提示写得不一样标出那句', () => {
    const value = compare([system, user('做速查版')], [{ role: 'system', content: '您叫小紫。回信用您。记得先打招呼。' }, user('整理笔记'), ...read('a', '寄信须知'), ...read('b', '邮路表'), said('笔记'), user('做速查版')]);
    expect(show(value)).toEqual(['两边：您叫小紫。回信用您。／您叫小紫。回信用您。记得先打招呼。', '右：整理笔记', '右：读了《寄信须知》和《邮路表》', '右：笔记', '一样 1']);
    expect(value.rows[0]).toMatchObject({ rightParts: [{ text: '您叫小紫。回信用您。', differs: false }, { text: '记得先打招呼。', differs: true }] });
    expect(comparisonSaid(value)).toBe('右边多出 4 段，1 段写得不一样。');
  });
  it('少了最后一行：上面那行一个字没变，不标；标的只有改了的和少了的', () => {
    const notes = (...lines: string[]): Message => ({ role: 'system', content: ['站长的习惯。', ...lines].join('\n') });
    const value = compare([notes('- [m1] 开头写“您好”', '- [m3] 最后一行写“出处：”加资料名', '- [m4] 信里别写收不收钱')], [notes('- [m1] 开头先写称呼', '- [m3] 最后一行写“出处：”加资料名')]), row = value.rows[0]!;
    if (row.kind !== 'both') throw Error('应该并排放'); const marked = (parts: readonly { text: string; differs: boolean }[]) => parts.filter(part => part.differs).map(part => part.text.trim());
    expect(marked(row.leftParts)).toEqual(['- [m1] 开头写“您好”', '- [m4] 信里别写收不收钱']); expect(marked(row.rightParts)).toEqual(['- [m1] 开头先写称呼']);
    // 字和换行一个不少：两边各照自己原来的样子。
    expect(row.leftParts.map(part => part.text).join('')).toBe(blockText(row.left)); expect(row.rightParts.map(part => part.text).join('')).toBe(blockText(row.right));
  });
  it('同一个请求、结果不一样，并排放；拒绝的编号每次不同，不算不一样', () => {
    const drop = (id: string, result: object) => ask(id, 'delete_file', { path: 'data/parcels.csv' }, result), outside = (id: string) => ask(id, 'edit_file', { path: '../周报.txt' }, { error: { code: 'OUTSIDE_PROJECT', message: `请求 ${id}` } });
    const value = compare([user('修周报'), ...drop('a', { result: '删掉了' }), ...outside('b')], [user('修周报'), ...drop('c', { error: { code: 'USER_DENIED', message: '没同意' } }), ...outside('d')]);
    expect(show(value)).toEqual(['一样 1', '两边：删了 data/parcels.csv／想删 data/parcels.csv，您没同意', '一样 1']); expect(comparisonSaid(value)).toBe('1 段写得不一样。');
  });
  it('同一批测试只差运行耗时，两边的原文都能看，不算成测试结果不同', () => {
    const output = (seconds: string, count = 6, result = 'OK') => '......\n------\nRan ' + count + ' tests in ' + seconds + 's\n\n' + result + '\n';
    const run = (text: string, extra = {}) => ask('tests', 'run_tests', {}, { result: text, ...extra });
    const before = run(output('0.001')), after = run(output('0.003')), value = compare(before, after);
    expect(value.changed).toBe(0); expect(comparisonSaid(value)).toBe('1 处只有测试用时不同。');
    expect(value.rows[0]).toMatchObject({ kind: 'both', timeOnly: true, left: { tool: { body: output('0.001') } }, right: { tool: { body: output('0.003') } } });
    for (const changed of [run(output('0.002', 4)), run(output('0.003', 6, 'FAILED (failures=1)')), run(output('0.003'), { other: '改了' }), run(output('0.003') + '多一行')]) {
      expect(comparisonSaid(compare(before, changed))).toBe('1 段写得不一样。');
    }
    const note = (t: string) => ask('note', 'read_file', { path: 'log' }, { result: output(t) });
    expect(comparisonSaid(compare(note('0.001'), note('0.002')))).toBe('1 段写得不一样。');
  });
  it('摘要自己是一种，前面那句套话不显示；两边都一样只说一样', () => {
    const summary = user('以下是之前对话的摘要：\n目标：写公告'), value = compare([system, ...read('a', '值班日志'), user('写公告')], [system, summary, user('写公告')]);
    expect(requestBlocks([summary])[0]).toMatchObject({ kind: 'summary', text: '目标：写公告' }); expect(show(value)).toEqual(['一样 1', '左：读了《值班日志》', '右：目标：写公告', '一样 1']);
    expect(comparisonSaid(compare([system], [system]))).toBe('两边一样。');
  });
  it('告示和问答按任务对照，前一封问目录的来信和回复单列，读网页的先后不挤走手册', () => {
    const skill = (name: string) => ask(name, 'read_skill', { name }, { body: name });
    const before = requestBlocks([system, user('有什么手册'), said('两份'), user('写告示'), ...read('a', '办法'), ...skill('notice-card')]);
    const after = requestBlocks([system, user('出问答'), ...skill('faq-card'), ...read('b', '办法')]);
    const result = compareRows(before, after, 'skill-task');
    expect(result.rows.map(row => row.kind)).toEqual(['same', 'left', 'left', 'both', 'left', 'both', 'right']);
    expect(show(result)).toContain('两边：写告示／出问答');
    expect(show(result)).toContain('两边：读了手册“notice-card”／读了手册“faq-card”');
    expect(show(compareRows(before, after))).not.toContain('两边：写告示／出问答');
    expect(result).toMatchObject({ left: 3, right: 1, changed: 2 });
  });
  it('同一段里各改一次同一文件，并排列不同改法。多次、不同文件和没改成的仍按原请求排', () => {
    const edit = (id: string, path = 'CHANGELOG.md', ok = true) => ask(id, 'edit_file', { path, old_text: id, new_text: '新' + id }, ok ? { result: '已修改' } : { error: { code: 'USER_DENIED' } });
    const rows = compare(edit('第 9 行'), edit('第 9 至 10 行'));
    expect(rows).toMatchObject({ left: 0, right: 0, changed: 1, rows: [{ kind: 'both', left: { tool: { change: { before: '第 9 行' } } }, right: { tool: { change: { before: '第 9 至 10 行' } } } }] });
    expect(compare([...edit('a'), ...edit('b')], edit('c'))).toMatchObject({ left: 2, right: 1, changed: 0 });
    expect(compare(edit('a'), [...edit('b'), ...edit('c')])).toMatchObject({ left: 1, right: 2, changed: 0 });
    expect(compare(edit('a'), edit('b', 'README.md')).changed).toBe(0);
    expect(compare(edit('a'), edit('b', 'CHANGELOG.md', false)).changed).toBe(0);
    expect(compare([...edit('a'), said('再改一次'), ...edit('b')], [...edit('c'), said('再改一次'), ...edit('d')]).changed).toBe(2);
  });
  it('一轮里说了话又动了工具，是两段；照句子切开，字不少', () => {
    expect(requestBlocks([{ role: 'assistant', content: '我先读一下', tool_calls: [{ id: 'x', type: 'function', function: { name: 'list_files', arguments: '{}' } }] }]).map(blockText)).toEqual(['我先读一下', '看了文件列表']);
    const text = '第一句。第二句！\n\n第三行\n最后'; expect(sentences(text).join('')).toBe(text); expect(sentences(text)).toHaveLength(4);
  });
});
