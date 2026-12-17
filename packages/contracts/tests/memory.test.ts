// 记忆的格式和改动规则：记、改、划、清空，原话核对，像密码的判断，发给模型的写法。
import { describe, expect, it } from 'vitest';
import { activeMemories, applyMemoryAction, emptyMemoryBook, looksLikeCredential, MEMORY_ERROR, MEMORY_INTRO, MEMORY_LIMITS, MemoryBookSchema, memoryNotes, memoryNotesIn, memoryText, projectToolResult, withMemory, quoteInMessage, toolFailureDisposition, type MemoryAction, type MemoryBook, type MemorySource } from '../src';

const run = (quote: string, at = '2026-12-17T14:05:00.000Z'): MemorySource => ({ by: 'run', sessionId: 's2', runId: 'r1', quote, at });
const panel = (at = '2026-12-17T15:00:00.000Z'): MemorySource => ({ by: 'panel', at });
function apply(book: MemoryBook, action: MemoryAction) { const next = applyMemoryAction(book, action); MemoryBookSchema.parse(next.book); return next; }
function remembered(...contents: string[]): MemoryBook {
  return contents.reduce((book, content) => apply(book, { kind: 'remember', content, source: run(content) }).book, emptyMemoryBook());
}

describe('原话核对', () => {
  const message = '回信有几个习惯，你记一下：开头写“您好”。一封不超过 80 个字。';
  it('是站长消息里连着的一段就算，不看空格和标点', () => {
    expect(quoteInMessage(message, '开头写“您好”')).toBe(true);
    expect(quoteInMessage(message, '开头写您好')).toBe(true);
    expect(quoteInMessage(message, '一封不超过80个字')).toBe(true);
    expect(quoteInMessage(message, '一封 不超过 80 个字！')).toBe(true);
  });
  it('改了字、跳着摘、只有标点都不算', () => {
    expect(quoteInMessage(message, '开头写你好')).toBe(false);
    expect(quoteInMessage(message, '开头写一封')).toBe(false);
    expect(quoteInMessage(message, '“”。！')).toBe(false);
  });
});

describe('像密码或 key', () => {
  it.each(['sk-abc', '我的 key 是 sk-123', 'a'.repeat(24), 'AbCd1234AbCd1234AbCd1234', '密码是 123', '口令：芝麻开门'])('拦下 %s', text => expect(looksLikeCredential(text)).toBe(true));
  it.each(['回信开头写“您好”。', '一封回信不超过 80 个字。', 'https://yizhan.example/cabinet/lost-and-found', 'task-list 写清楚', 'a'.repeat(23)])('不拦 %s', text => expect(looksLikeCredential(text)).toBe(false));
});

describe('记一条', () => {
  it('编号从 m1 起，带着来源；结果是一句话加编号', () => {
    const { book, outcome } = apply(emptyMemoryBook(), { kind: 'remember', content: '  回信开头写“您好”。 ', source: run('开头写“您好”') });
    expect(outcome).toEqual({ ok: true, outcome: 'added', id: 'm1', message: '记好了：m1' });
    expect(book.entries).toEqual([{ id: 'm1', content: '回信开头写“您好”。', source: run('开头写“您好”'), status: 'active', history: [], forgottenBy: null }]);
    expect(book.log).toEqual([{ action: 'remember', id: 'm1', source: run('开头写“您好”') }]);
    expect(apply(book, { kind: 'remember', content: '一封不超过 80 个字。', source: run('不超过 80 个字') }).outcome).toMatchObject({ id: 'm2' });
  });
  it('一模一样的内容不新建，返回原来那条', () => {
    const book = remembered('回信开头写“您好”。'), next = apply(book, { kind: 'remember', content: '回信开头写“您好”。', source: run('开头写“您好”') });
    expect(next.outcome).toEqual({ ok: true, outcome: 'duplicate', id: 'm1', message: '已经记过了：m1' }); expect(next.book).toBe(book);
  });
  it('有效记录满 20 条不收；划掉一条以后能再记', () => {
    const full = remembered(...Array.from({ length: MEMORY_LIMITS.maxActive }, (_, index) => `习惯第 ${index + 1} 条`));
    const refused = apply(full, { kind: 'remember', content: '再来一条', source: run('再来一条') });
    expect(refused.outcome).toEqual({ ok: false, issue: { code: MEMORY_ERROR.full, message: '本子记满了，先划掉不用的。' } }); expect(refused.book).toBe(full);
    const room = apply(full, { kind: 'forget', id: 'm3', source: run('第三条不要了') }).book;
    expect(apply(room, { kind: 'remember', content: '再来一条', source: run('再来一条') }).outcome).toMatchObject({ ok: true, id: 'm21' });
  });
  it.each([
    ['', MEMORY_ERROR.invalid, '内容是空的，没记。'],
    ['字'.repeat(101), MEMORY_ERROR.invalid, '一条最多 100 个字，现在是 101 个字。'],
    ['站长的密码是 1234', MEMORY_ERROR.credential, '这像是密码或 key，不记。']
  ])('内容 %j 不收', (content, code, message) => {
    expect(apply(emptyMemoryBook(), { kind: 'remember', content, source: run('站长说的话') }).outcome).toEqual({ ok: false, issue: { code, message } });
  });
  it('原话太短、太长、像 key 都不收', () => {
    for (const quote of ['好的', '字'.repeat(101)]) expect(apply(emptyMemoryBook(), { kind: 'remember', content: '回信开头写您好', source: run(quote) }).outcome).toMatchObject({ ok: false, issue: { code: MEMORY_ERROR.invalid } });
    expect(apply(emptyMemoryBook(), { kind: 'remember', content: '回信开头写您好', source: run('sk-1234567890') }).outcome).toMatchObject({ ok: false, issue: { code: MEMORY_ERROR.credential } });
  });
  it('100 个字正好收下', () => {
    expect(apply(emptyMemoryBook(), { kind: 'remember', content: '字'.repeat(100), source: run('字字字字') }).outcome).toMatchObject({ ok: true });
  });
});

describe('改一条、划一条', () => {
  it('改了以后编号不变，旧的一版留在 history 里，不再发给模型', () => {
    const book = remembered('回信开头写“您好”。');
    const { book: next, outcome } = apply(book, { kind: 'revise', id: 'm1', content: '回信开头先写客人的称呼，再写“您好”。', source: run('先写客人的称呼', '2026-12-17T16:00:00.000Z') });
    expect(outcome).toEqual({ ok: true, outcome: 'revised', id: 'm1', message: '改好了：m1' });
    expect(next.entries[0]).toMatchObject({ id: 'm1', status: 'active', content: '回信开头先写客人的称呼，再写“您好”。', history: [{ content: '回信开头写“您好”。', source: run('回信开头写“您好”。'), replacedAt: '2026-12-17T16:00:00.000Z' }] });
    expect(memoryNotes(next)).toEqual([{ id: 'm1', content: '回信开头先写客人的称呼，再写“您好”。' }]);
    expect(book.entries[0]!.content).toBe('回信开头写“您好”。');
  });
  it('划掉以后留着，标明谁划的，不再发给模型；再划一次是“没有这一条”', () => {
    const book = remembered('回信开头写“您好”。', '信里别写收不收钱。');
    const { book: next, outcome } = apply(book, { kind: 'forget', id: 'm2', source: run('钱的那条不用了') });
    expect(outcome).toEqual({ ok: true, outcome: 'forgotten', id: 'm2', message: '划掉了：m2' });
    expect(next.entries[1]).toMatchObject({ status: 'forgotten', forgottenBy: run('钱的那条不用了') });
    expect(activeMemories(next).map(entry => entry.id)).toEqual(['m1']);
    expect(apply(next, { kind: 'forget', id: 'm2', source: run('钱的那条不用了') }).outcome).toEqual({ ok: false, issue: { code: MEMORY_ERROR.notFound, message: '没有这一条：m2。' } });
    expect(apply(next, { kind: 'revise', id: 'm2', content: '新的', source: run('钱的那条不用了') }).outcome).toMatchObject({ ok: false, issue: { code: MEMORY_ERROR.notFound } });
  });
  it('编号不存在：没有这一条', () => {
    expect(apply(remembered('回信开头写您好'), { kind: 'revise', id: 'm9', content: '新的', source: run('站长说的话') }).outcome).toEqual({ ok: false, issue: { code: MEMORY_ERROR.notFound, message: '没有这一条：m9。' } });
  });
  it('改成另一条已有的内容：不改，指出那一条', () => {
    const book = remembered('回信开头写您好', '一封不超过 80 个字');
    const next = apply(book, { kind: 'revise', id: 'm1', content: '一封不超过 80 个字', source: run('站长说的话') });
    expect(next.outcome).toEqual({ ok: true, outcome: 'duplicate', id: 'm2', message: '已经记过了：m2' }); expect(next.book).toBe(book);
  });
  it('站长在记忆页改：来源记成记忆页，不要原话', () => {
    const next = apply(remembered('回信开头写您好'), { kind: 'revise', id: 'm1', content: '回信开头先写称呼', source: panel() }).book;
    expect(next.entries[0]).toMatchObject({ content: '回信开头先写称呼', source: { by: 'panel' } });
    expect(next.log.at(-1)).toEqual({ action: 'revise', id: 'm1', source: panel() });
  });
});

describe('全部清空', () => {
  it('清掉全部记录并记一笔；编号不回到 m1', () => {
    const book = apply(remembered('甲的习惯一条', '乙的习惯一条'), { kind: 'forget', id: 'm1', source: panel() }).book;
    const { book: next, outcome } = apply(book, { kind: 'clear', source: panel('2026-12-17T18:00:00.000Z') });
    expect(outcome).toEqual({ ok: true, outcome: 'cleared', id: null, message: '清空了，原来有 2 条。', count: 2 });
    expect(next.entries).toEqual([]); expect(next.log.at(-1)).toEqual({ action: 'clear', id: null, source: panel('2026-12-17T18:00:00.000Z'), count: 2 });
    expect(apply(next, { kind: 'remember', content: '丙的习惯一条', source: run('丙的习惯一条') }).outcome).toMatchObject({ id: 'm3' });
  });
});

describe('发给模型的写法', () => {
  it('开头一句固定，每条带编号；划掉的不带', () => {
    const book = apply(remembered('回信开头写“您好”。', '一封回信不超过 80 个字。', '信里别写钱。'), { kind: 'forget', id: 'm3', source: run('钱的不要了') }).book;
    expect(memoryText(memoryNotes(book))).toBe(`${MEMORY_INTRO}\n- [m1] 回信开头写“您好”。\n- [m2] 一封回信不超过 80 个字。`);
  });
  it('一条也没有就什么都不接', () => { expect(memoryText([])).toBe(''); expect(withMemory('你是员工。', [])).toBe('你是员工。'); });
  it('内容里有换行：发给模型时还是一行', () => expect(memoryText([{ id: 'm1', content: '开头写\n站长您好' }])).toBe(`${MEMORY_INTRO}\n- [m1] 开头写 站长您好`));
  it('从请求里认回带了哪几条', () => {
    const notes = [{ id: 'm1', content: '回信开头写“您好”。' }, { id: 'm4', content: '最后一行写出处。' }];
    expect(memoryNotesIn([{ role: 'system', content: withMemory('你是员工。', notes) }, { role: 'user', content: '写信' }])).toEqual(notes);
    expect(memoryNotesIn([{ role: 'system', content: memoryText(notes) }])).toEqual(notes);
    expect(memoryNotesIn([{ role: 'system', content: '你是员工。' }])).toEqual([]); expect(memoryNotesIn([{ role: 'user', content: memoryText(notes) }])).toEqual([]);
    // 学员自己在系统提示里写了这句话，后面不是记录，不算。
    expect(memoryNotesIn([{ role: 'system', content: `${memoryText(notes)}\n\n最后再检查一遍。` }])).toEqual([]);
  });
});

describe('工具结果交给模型的样子', () => {
  it('成功只交那一句话；错误回传给模型，运行继续', () => {
    expect(projectToolResult({ status: 'success', tool_call_id: 't', callId: 'c', value: { memory: 'remember', outcome: 'added', id: 'm3', message: '记好了：m3', callId: 'c' } })).toBe('{"result":"记好了：m3"}');
    for (const code of [MEMORY_ERROR.notQuoted, MEMORY_ERROR.credential, MEMORY_ERROR.full, MEMORY_ERROR.notFound, MEMORY_ERROR.invalid, MEMORY_ERROR.storage]) expect(toolFailureDisposition({ code, source: 'environment', message: 'x', path: [], retryable: false, severity: 'error' })).toBe('recoverable');
    expect(toolFailureDisposition({ code: MEMORY_ERROR.unavailable, source: 'configuration', message: 'x', path: [], retryable: false, severity: 'error' })).toBe('failed');
  });
});
