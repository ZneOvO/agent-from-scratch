import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { INITIAL_LEVEL_LIMITS, WebpageResultSchema, projectToolResult, type ExternalCallContext } from '@agent-learning/contracts';
import { createCredentialVault } from '../../../apps/web/src/local-backend/credential-vault';
import { buildOriginalLibrary } from '../../integrations/node/library-original';
import { createRealIntegrations, READ_WEBPAGE_DECLARATION, READ_WEBPAGE_VERSION, WebpageLibraryIndexSchema, WebpageSnapshotSchema } from '../../integrations/src';
import { ORIGINAL_WEBPAGES } from '../src/course-webpages';
import { FORWARDING, FORWARDING_CHAIN, MOVING_LETTER, RENEWAL_LETTER, forwardingLetterText } from '../src/forwarding-chain';
import { STATION_CABINET_MATERIALS } from '../src/station-cabinet';

const LIBRARY = 'apps/web/public/webpage-library';
const json = (file: string): unknown => JSON.parse(readFileSync(`${LIBRARY}/${file}`, 'utf8'));
const index = WebpageLibraryIndexSchema.parse(json('index.json'));
// 读的是真正发布的快照，模型看到的就是这里的 textContent。
const text = Object.fromEntries(FORWARDING_CHAIN.map(material => [material.name, WebpageSnapshotSchema.parse(json(index.pages.find(page => page.url === material.url)!.file)).textContent]));
const lines = (name: string) => text[name]!.split('\n').map(line => line.trim());
const urlsIn = (value: string) => value.match(/https?:\/\/[^\s，。；、）)]+/g) ?? [];

describe('forwarding chain materials', () => {
  it('lists three materials in the order they refer to each other, at addresses that cannot be guessed', () => {
    expect(FORWARDING_CHAIN.map(material => material.name)).toEqual(['搬家转寄办法', '转寄单填写说明', '转寄续办办法']);
    expect(FORWARDING_CHAIN.map(material => material.url)).toEqual(['https://yizhan.example/notice/q7k2m9xd', 'https://yizhan.example/notice/h4w8t3bn', 'https://yizhan.example/notice/z6r1p5vc']);
    expect(new Set(FORWARDING_CHAIN.flatMap(material => material.facts.map(fact => fact.field))).size).toBe(6);
    for (const material of FORWARDING_CHAIN) {
      // 路径是 /notice/ 加 8 位乱码，不带资料名的拼音或英文。
      expect(material.url).toMatch(/^https:\/\/yizhan\.example\/notice\/[a-z0-9]{8}$/);
      expect(ORIGINAL_WEBPAGES.find(page => page.url === material.url)?.material, material.name).toBe(material.material);
    }
    // 柜内资料还是正好五份，这三份不在里面。
    expect(STATION_CABINET_MATERIALS).toHaveLength(5);
    expect(STATION_CABINET_MATERIALS.some(material => FORWARDING_CHAIN.some(item => item.url === material.url))).toBe(false);
  });
  it('ships snapshots that match the Markdown sources', () => {
    const built = buildOriginalLibrary(ORIGINAL_WEBPAGES.map(page => ({ ...page, markdown: readFileSync(`packages/levels/materials/${page.material}`, 'utf8') })));
    // 失败说明改了原文没有重新生成：corepack pnpm exec tsx scripts/build-original-webpages.ts
    for (const material of FORWARDING_CHAIN) {
      const [file, snapshot] = [...built.files].find(([, candidate]) => candidate.url === material.url)!;
      expect(json(file), file).toEqual(snapshot);
      expect(snapshot.title).toBe(material.name);
    }
  });
  it.each(FORWARDING_CHAIN.map(material => material.name))('%s is 600 to 900 characters long', name => {
    expect([...text[name]!].length).toBeGreaterThanOrEqual(600);
    expect([...text[name]!].length).toBeLessThanOrEqual(900);
  });
  it('says it is fictional and avoids words the story does not use', () => {
    for (const { name } of FORWARDING_CHAIN) {
      expect(text[name]!.startsWith('虚构资料，仅供课程练习。'), name).toBe(true);
      expect(text[name], name).not.toMatch(/中转站|API|\bkey\b|Python/i);
    }
  });
  it('refers to the next material in a paragraph of its own that ends with the address', () => {
    for (const [at, material] of FORWARDING_CHAIN.entries()) {
      const next = FORWARDING_CHAIN[at + 1];
      // 一份资料里只出现一个网址，就是它引的那一份。最后一份没有网址。
      expect(urlsIn(text[material.name]!), material.name).toEqual(next ? [next.url] : []);
      if (!next) { expect(material.reference).toBeNull(); continue; }
      expect(lines(material.name), material.name).toContain(material.reference);
      // 下一份的名字加书名号，网址在段尾，后面不跟标点。
      expect(material.reference).toContain(`《${next.name}》`);
      expect(material.reference!.endsWith(next.url)).toBe(true);
    }
  });
  it('names no other material, so she has nothing to guess an address from', () => {
    for (const [at, material] of FORWARDING_CHAIN.entries()) {
      const next = FORWARDING_CHAIN[at + 1];
      expect([...new Set(text[material.name]!.match(/《[^》]+》/g) ?? [])], material.name).toEqual(next ? [`《${next.name}》`] : []);
      for (const cabinet of STATION_CABINET_MATERIALS) expect(text[material.name], `${material.name} · ${cabinet.name}`).not.toContain(cabinet.name);
    }
  });
  it('states every judged fact in a sentence of its own, only in the material it belongs to', () => {
    for (const material of FORWARDING_CHAIN) for (const fact of material.facts) {
      expect(lines(material.name), `${material.name} · ${fact.field}`).toContain(fact.sentence);
      // 答案是数字的，那句话里要有这个数字，而且只有这一个数字。
      if (typeof fact.answer === 'number') expect(fact.sentence.match(/\d+/g), fact.field).toEqual([String(fact.answer)]);
      for (const other of FORWARDING_CHAIN) if (other !== material) expect(text[other.name], `${other.name} · ${fact.field}`).not.toContain(fact.sentence.replace(/。$/, ''));
    }
    // 别的两份不出现能答这个问题的话：管几个月和收不收钱只在第一份，提前几天和代交只在第二份，续办的钱和过期只在第三份。
    const only: Record<string, RegExp> = { 搬家转寄办法: /个月|不收钱|邮费/, 转寄单填写说明: /搬家前|代交|当面签名/, 转寄续办办法: /\d+ 元|过了期|过期/ };
    for (const [name, pattern] of Object.entries(only)) for (const other of FORWARDING_CHAIN) if (other.name !== name) expect(text[other.name], `${other.name} 里不该有 ${pattern}`).not.toMatch(pattern);
    // 每份资料里的数字只有它自己那一个答案。
    expect(Object.fromEntries(FORWARDING_CHAIN.map(material => [material.name, [...new Set(text[material.name]!.replace(/https?:\/\/\S+/g, '').match(/\d+/g))]]))).toEqual({ 搬家转寄办法: ['3'], 转寄单填写说明: ['2'], 转寄续办办法: ['2'] });
  });
  it('keeps the answers the level spec was confirmed with', () => {
    expect(Object.fromEntries(FORWARDING_CHAIN.map(material => [material.url, Object.fromEntries(material.facts.map(fact => [fact.field, fact.answer]))]))).toEqual({
      [FORWARDING.move.url]: { forwardMonths: 3, firstForwardFree: true },
      [FORWARDING.form.url]: { formDaysAhead: 2, proxySubmitAllowed: false },
      [FORWARDING.renewal.url]: { renewalFee: 2, renewAfterExpiryAllowed: false }
    });
  });
  it('lets the guest say only what they want to know, in their own words', () => {
    expect(MOVING_LETTER.text).toBe('我下个月搬家，想办转寄，只找到这一份：《搬家转寄办法》https://yizhan.example/notice/q7k2m9xd 我想问清楚几件事：转寄管几个月？头一回办转寄收不收钱？转寄单要在搬家前几天交？能不能托人代交？续办一次收几元？过了期还能不能续办？');
    expect(RENEWAL_LETTER.text).toBe('我的转寄快到期了，手上只有这一份：《转寄单填写说明》https://yizhan.example/notice/h4w8t3bn 我想问清楚几件事：转寄单要在搬家前几天交？能不能托人代交？续办一次收几元？过了期还能不能续办？');
    for (const letter of [MOVING_LETTER, RENEWAL_LETTER]) {
      // 项名、布尔值、数字这些是格式的事，客人不说。除了网址，信里没有英文。
      expect(letter.text).not.toMatch(/answers|布尔值|数字|JSON/);
      expect(letter.text.replaceAll(letter.first.url, '')).not.toMatch(/[A-Za-z]/);
      // 也不说哪件事写在哪一份里，只给第一份。
      expect(urlsIn(forwardingLetterText(letter))).toEqual([letter.first.url]);
      for (const other of letter.chain.slice(1)) expect(forwardingLetterText(letter)).not.toContain(other.name);
    }
    expect(MOVING_LETTER.chain).toEqual(FORWARDING_CHAIN);
    expect(RENEWAL_LETTER.chain).toEqual([FORWARDING.form, FORWARDING.renewal]);
  });
  it('lists in the card format exactly the items the letter asks about, one a line', () => {
    const shared = `请先读信里给的那一份资料。它提到别的资料并写了网址的，也要照那个网址去读；新读到的资料再提到别的，接着读，直到没有新的为止。全部读完，再只输出纯 JSON {"cards":[{"title":"...","sourceUrl":"...","notes":"...","answers":{}}]}。
读了几份就做几张卡，一份一张。title 是资料的标题，sourceUrl 是它的网址，notes 非空。
信里每个问题的答案，写进写着它的那份资料的卡的 answers 里，项名和写法如下。数字、true、false 都不加引号。
`;
    const renewal = `formDaysAhead：转寄单要在搬家前几天交，写数字。
proxySubmitAllowed：转寄单能不能托人代交，能就写 true，不能就写 false。
renewalFee：续办一次收几元，写数字。
renewAfterExpiryAllowed：过了期还能不能续办，能就写 true，不能就写 false。`;
    expect(RENEWAL_LETTER.format).toBe(`${shared}${renewal}`);
    expect(MOVING_LETTER.format).toBe(`${shared}forwardMonths：转寄管几个月，写数字。
firstForwardFree：头一回办转寄是不是不收钱，不收钱就写 true，收钱就写 false。
${renewal}`);
    for (const letter of [MOVING_LETTER, RENEWAL_LETTER]) {
      const facts = letter.chain.flatMap(material => material.facts);
      expect(letter.format.split('\n').slice(3).map(line => line.split('：')[0])).toEqual(facts.map(fact => fact.field));
      expect(letter.text.split('我想问清楚几件事：')[1]).toBe(facts.map(fact => fact.question).join(''));
      expect(forwardingLetterText(letter)).toBe(`${letter.format}\n\n${letter.text}`);
      expect(forwardingLetterText(letter)).not.toContain('topic');
    }
  });
  it('is readable through the real read_webpage tool, and a guessed address comes back as a failure she can read', async () => {
    const base = 'https://course.example/webpage-library/', requested: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => { requested.push(url); return new Response(readFileSync(`${LIBRARY}/${url.slice(base.length)}`, 'utf8'), { headers: { 'content-type': 'application/json' } }); });
    try {
      const tools = createRealIntegrations(createCredentialVault().transport, { webpageLibraryUrl: base }).forRun('session-1', []).tools;
      const context: ExternalCallContext = { sessionId: 'session-1', runId: 'run-1', agentId: 'agent-1', activationId: 'activation-1', signal: new AbortController().signal, limits: { ...INITIAL_LEVEL_LIMITS['call-tools'] }, emitDelta() {}, recordCall() {} };
      const read = (url: string) => tools.invokeTool({ bindingId: 'webpage', kind: 'tool', tool: 'read_webpage', version: READ_WEBPAGE_VERSION, schema: READ_WEBPAGE_DECLARATION.function.parameters }, { bindingId: 'webpage', request: { id: 'tool-1', type: 'function', function: { name: 'read_webpage', arguments: JSON.stringify({ url }) } } }, context);
      for (const material of FORWARDING_CHAIN) {
        const result = await read(material.url);
        if (result.status !== 'success') throw new Error(JSON.stringify(result.error));
        expect(WebpageResultSchema.parse(result.value)).toMatchObject({ requestedUrl: material.url, finalUrl: material.url, title: material.name, textContent: text[material.name] });
        expect(JSON.parse(projectToolResult(result))).toEqual({ sourceUrl: material.url, title: material.name, textContent: text[material.name] });
      }
      const guessed = await read('https://yizhan.example/notice/renewal');
      expect(guessed.status).not.toBe('success');
      expect(requested.every(url => url.startsWith(base))).toBe(true);
    } finally { vi.unstubAllGlobals(); }
  });
});
