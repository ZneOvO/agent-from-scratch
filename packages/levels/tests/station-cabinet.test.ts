import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { INITIAL_LEVEL_LIMITS, WebpageResultSchema, projectToolResult, type ExternalCallContext } from '@agent-learning/contracts';
import { createCredentialVault } from '../../../apps/web/src/local-backend/credential-vault';
import { buildOriginalLibrary } from '../../integrations/node/library-original';
import { createRealIntegrations, READ_WEBPAGE_DECLARATION, READ_WEBPAGE_VERSION, WebpageLibraryIndexSchema, WebpageSnapshotSchema } from '../../integrations/src';
import { ORIGINAL_WEBPAGES, originalMarkdown } from '../src/course-webpages';
import { STATION_CABINET, STATION_CABINET_MATERIALS, STATION_QUIZ_QUESTIONS } from '../src/station-cabinet';

const LIBRARY = 'apps/web/public/webpage-library';
const json = (file: string): unknown => JSON.parse(readFileSync(`${LIBRARY}/${file}`, 'utf8'));
const index = WebpageLibraryIndexSchema.parse(json('index.json'));
// 读的是真正发布的快照，模型看到的就是这里的 textContent。
const text = Object.fromEntries(STATION_CABINET_MATERIALS.map(material => [material.name, WebpageSnapshotSchema.parse(json(index.pages.find(page => page.url === material.url)!.file)).textContent]));
const lines = (name: string) => text[name]!.split('\n').map(line => line.trim());

describe('station cabinet materials', () => {
  it('lists five materials with their own names, topics, addresses and fields', () => {
    expect(STATION_CABINET_MATERIALS.map(material => material.name)).toEqual(['寄信须知', '线路时刻表', '价目表', '失物招领办法', '代收包裹须知']);
    for (const key of ['name', 'topic', 'url', 'material'] as const) expect(new Set(STATION_CABINET_MATERIALS.map(material => material[key])).size, key).toBe(5);
    expect(new Set(STATION_CABINET_MATERIALS.flatMap(material => material.facts.map(fact => fact.field))).size).toBe(10);
    for (const material of STATION_CABINET_MATERIALS) {
      expect(material.url).toMatch(/^https:\/\/yizhan\.example\/cabinet\/[a-z-]+$/);
      expect(ORIGINAL_WEBPAGES.find(page => page.url === material.url)?.material, material.name).toBe(material.material);
    }
  });
  it('ships snapshots that match the Markdown sources', () => {
    const built = buildOriginalLibrary(ORIGINAL_WEBPAGES.map(page => ({ url: page.url, writtenOn: page.writtenOn, markdown: originalMarkdown(page, readFileSync(`packages/levels/materials/${page.material}`, 'utf8')) })));
    // 失败说明改了原文没有重新生成：corepack pnpm exec tsx scripts/build-original-webpages.ts
    for (const material of STATION_CABINET_MATERIALS) {
      const [file, snapshot] = [...built.files].find(([, candidate]) => candidate.url === material.url)!;
      expect(json(file), file).toEqual(snapshot);
      expect(snapshot.title).toBe(material.name);
    }
  });
  // 细案定的是每份 600–900 字。字数按模型收到的正文数，包括标点和换行，不包括标题。
  it.each(STATION_CABINET_MATERIALS.map(material => material.name))('%s is 600 to 900 characters long', name => {
    expect([...text[name]!].length).toBeGreaterThanOrEqual(600);
    expect([...text[name]!].length).toBeLessThanOrEqual(900);
  });
  it('says it is fictional and avoids words the story does not use', () => {
    for (const { name } of STATION_CABINET_MATERIALS) {
      expect(text[name]!.startsWith('虚构资料，仅供课程练习。'), name).toBe(true);
      expect(text[name], name).not.toMatch(/中转站|API|\bkey\b|Python/i);
    }
  });
  it('states every judged fact in a sentence of its own, in the material it belongs to', () => {
    for (const material of STATION_CABINET_MATERIALS) for (const fact of material.facts) {
      expect(lines(material.name), `${material.name} · ${fact.field}`).toContain(fact.sentence);
      // 答案是数字的，那句话里要有这个数字，而且只有这一个数字。
      if (typeof fact.answer === 'number') expect(fact.sentence.match(/\d+/g), fact.field).toEqual([String(fact.answer)]);
    }
  });
  it('keeps the answers the level specs were confirmed with', () => {
    const answers = Object.fromEntries(STATION_CABINET_MATERIALS.map(material => [material.topic, Object.fromEntries(material.facts.map(fact => [fact.field, fact.answer]))]));
    expect(answers).toEqual({
      mailing: { maxLetterGrams: 20, liquidAllowed: false }, timetable: { harborRunsPerDay: 3, foothillRunsOnSunday: false },
      prices: { urgentLetterPrice: 3, receiptFree: true }, lostAndFound: { keepDays: 30, feeCharged: false }, parcels: { freeStorageDays: 3, proxyPickupAllowed: true }
    });
    expect(STATION_QUIZ_QUESTIONS.map(question => [question.id, question.material, question.answer])).toEqual([['max-weight', 'mailing', 20], ['heavy-letter', 'mailing', 3], ['harbor-runs', 'timetable', 3], ['foothill-runs', 'timetable', 2]]);
  });
  it('lets each quiz answer be read straight from its material', () => {
    for (const question of STATION_QUIZ_QUESTIONS) {
      expect(lines(STATION_CABINET[question.material].name).some(line => line.includes(question.sentence)), question.id).toBe(true);
      expect(question.sentence, question.id).toContain(String(question.answer));
    }
  });
  it('agrees with itself where two materials mention the same thing', () => {
    // 平信的重量和价钱，《寄信须知》和《价目表》各写了一遍。
    expect(text['寄信须知']).toContain('20 克以内的平信收 1 元。');
    expect(text['价目表']).toContain('平信 1 元一封，限 20 克以内。');
    // 登记台的开门和关门时间，三份资料都提到。
    for (const name of ['寄信须知', '线路时刻表', '代收包裹须知']) expect(text[name], name).toMatch(/傍晚五点/);
    // 班次时间只写在《线路时刻表》里，别的资料不写钟点，免得两边对不上。
    for (const { name } of STATION_CABINET_MATERIALS) if (name !== '线路时刻表') expect(text[name], name).not.toMatch(/\d{1,2}[:：]\d{2}/);
    expect([...new Set(text['线路时刻表']!.match(/\d{2}:\d{2}/g))].sort()).toEqual(['07:30', '08:00', '09:00', '12:00', '15:00', '17:30']);
    // 线路的名字和第六关一致。
    for (const line of ['码头线', '山脚线', '河湾线']) expect(text['线路时刻表']).toContain(line);
  });
  it('is readable through the real read_webpage tool, with or without a fragment', async () => {
    const base = 'https://course.example/webpage-library/', requested: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => { requested.push(url); return new Response(readFileSync(`${LIBRARY}/${url.slice(base.length)}`, 'utf8'), { headers: { 'content-type': 'application/json' } }); });
    try {
      const tools = createRealIntegrations(createCredentialVault().transport, { webpageLibraryUrl: base }).forRun('session-1', []).tools;
      const context: ExternalCallContext = { sessionId: 'session-1', runId: 'run-1', agentId: 'agent-1', activationId: 'activation-1', signal: new AbortController().signal, limits: { ...INITIAL_LEVEL_LIMITS['call-tools'] }, emitDelta() {}, recordCall() {} };
      for (const material of STATION_CABINET_MATERIALS) for (const url of [material.url, `${material.url}#top`]) {
        const result = await tools.invokeTool({ bindingId: 'webpage', kind: 'tool', tool: 'read_webpage', version: READ_WEBPAGE_VERSION, schema: READ_WEBPAGE_DECLARATION.function.parameters }, { bindingId: 'webpage', request: { id: 'tool-1', type: 'function', function: { name: 'read_webpage', arguments: JSON.stringify({ url }) } } }, context);
        if (result.status !== 'success') throw new Error(JSON.stringify(result.error));
        expect(WebpageResultSchema.parse(result.value)).toMatchObject({ requestedUrl: material.url, finalUrl: material.url, title: material.name, textContent: text[material.name] });
        expect(JSON.parse(projectToolResult(result))).toEqual({ sourceUrl: material.url, title: material.name, textContent: text[material.name] });
      }
      expect(requested.every(url => url.startsWith(base))).toBe(true);
    } finally { vi.unstubAllGlobals(); }
  });
});
