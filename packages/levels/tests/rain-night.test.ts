import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { INITIAL_LEVEL_LIMITS, WebpageResultSchema, projectToolResult, type ExternalCallContext } from '@agent-learning/contracts';
import { createCredentialVault } from '../../../apps/web/src/local-backend/credential-vault';
import { buildOriginalLibrary } from '../../integrations/node/library-original';
import { createRealIntegrations, READ_WEBPAGE_DECLARATION, READ_WEBPAGE_VERSION, WebpageLibraryIndexSchema, WebpageSnapshotSchema } from '../../integrations/src';
import { ORIGINAL_WEBPAGES } from '../src/course-webpages';
import { RAIN_NIGHT_ANSWERS, RAIN_NIGHT_MATERIALS, RAIN_NIGHT_TIMELINE, type RainNightMaterialName } from '../src/rain-night';

const LIBRARY = 'apps/web/public/webpage-library';
const json = (file: string): unknown => JSON.parse(readFileSync(`${LIBRARY}/${file}`, 'utf8'));
const index = WebpageLibraryIndexSchema.parse(json('index.json'));
const materials = Object.values(RAIN_NIGHT_MATERIALS);
// 读的是真正发布的快照，模型看到的就是这里的 textContent。
const text = Object.fromEntries(materials.map(material => [material.name, WebpageSnapshotSchema.parse(json(index.pages.find(page => page.url === material.url)!.file)).textContent])) as Record<RainNightMaterialName, string>;
const times = (value: string) => [...new Set(value.match(/\d{1,2}[:：]\d{2}/g) ?? [])].sort();

describe('rain night materials', () => {
  it('ships snapshots that match the Markdown sources', () => {
    const built = buildOriginalLibrary(ORIGINAL_WEBPAGES.map(page => ({ ...page, markdown: readFileSync(`packages/levels/materials/${page.material}`, 'utf8') })));
    // 失败说明改了原文没有重新生成：corepack pnpm exec tsx scripts/build-original-webpages.ts
    for (const [file, snapshot] of built.files) expect(json(file), file).toEqual(snapshot);
    for (const material of materials) expect([...built.files.values()].find(snapshot => snapshot.url === material.url)?.title).toBe(material.name);
  });
  // 长度决定第六关什么时候超出 12,000 token 的教学窗口。字数按模型收到的正文数，包括标点和换行。
  it.each([['值班日志', 4_300], ['客人来信', 9_700], ['线路记录', 5_800]] as const)('%s is within 5%% of its planned length', (name, planned) => {
    expect(Math.abs([...text[name]].length - planned) / planned).toBeLessThanOrEqual(0.05);
  });
  it('contains every standard time in its source, next to the event, and no other clock time anywhere', () => {
    expect(RAIN_NIGHT_TIMELINE).toHaveLength(13);
    const nearby: Record<string, RegExp> = {
      '21:40': /^21:40 雨变大，三条线路信号都变弱$/m, '22:05': /^22:05 山脚线断开，当晚最先断的一条$/m, '22:07': /^收到时间 22:07。.*说山脚那边没反应。$/m,
      '22:18': /^22:18 码头线断开$/m, '22:20': /^从 22:20 那一张开始，店里的订单全部卡住/m, '22:50': /^22:50 河湾线变慢，没有断$/m, '23:30': /^23:30 点备用灯，改用人工登记$/m,
      '00:15': /^00:15 抢修员出发去码头$/m, '01:20': /^01:20 码头线恢复$/m, '01:45': /^01:45 开始补寄积压的信$/m, '02:10': /^02:10 抢修员到达山脚$/m,
      '02:35': /^02:35 山脚线恢复，三条线路全部正常$/m, '05:30': /^05:30 积压的信全部寄出$/m
    };
    for (const moment of RAIN_NIGHT_TIMELINE) expect(text[moment.source], moment.time).toMatch(nearby[moment.time]!);
    // 判分只认这 13 个时间，所以资料里不能有别的时间，也不能把时间写到别人的资料里。
    for (const { name } of materials) expect(times(text[name]), name).toEqual(RAIN_NIGHT_TIMELINE.filter(moment => moment.source === name).map(moment => moment.time).sort());
    for (const { name } of materials) expect(text[name], name).not.toMatch(/[零〇一二三四五六七八九十两\d]+\s*点(?:钟|整|半|一刻|[零〇一二三四五六七八九十\d]+分)/u);
  });
  it('lists the standard times in the order of the night', () => {
    const minutes = RAIN_NIGHT_TIMELINE.map(({ time }) => { const [hour, minute] = time.split(':').map(Number); return (hour! < 12 ? hour! + 24 : hour!) * 60 + minute!; });
    expect(minutes).toEqual([...minutes].sort((left, right) => left - right));
    expect(new Set(minutes).size).toBe(13);
  });
  it('keeps the wrong claim in the log and the correction, with its reason, in the line records', () => {
    expect(text['值班日志']).toContain('最先出问题的是码头线。');
    expect(text['值班日志']).not.toContain('最先断的是山脚线');
    const lines = text['线路记录'];
    expect(lines).toContain('以仪器为准');
    expect(lines).toContain('更正：最先断的是山脚线，不是码头线');
    expect(lines).toContain('《值班日志》里有一行：“最先出问题的是码头线。”');
    expect(lines).toContain('所以第一个电话是从码头打来的');
    expect(lines).toContain(`最先断开的是${RAIN_NIGHT_ANSWERS.firstBrokenLine}，22:05。`);
  });
  it('separates the lines being restored from the letters being sent', () => {
    expect(RAIN_NIGHT_TIMELINE.find(moment => moment.time === RAIN_NIGHT_ANSWERS.allRecoveredAt)?.event).toContain('三条线路全部正常');
    expect(text['线路记录']).toContain(`山脚线 ${RAIN_NIGHT_ANSWERS.allRecoveredAt} 恢复。到这一刻，三条线路全部恢复正常。`);
    expect(text['值班日志']).toContain('这是信寄完的时间，不是线路修好的时间');
  });
  it('names 阿桂 only in the letters, where she asks not to be named', () => {
    expect(text['客人来信']).toContain('千万别写“阿桂”这两个字');
    expect(text['值班日志']).not.toContain('阿桂');
    expect(text['线路记录']).not.toContain('阿桂');
  });
  it('says it is fictional, numbers the letters correctly and avoids words the story does not use', () => {
    for (const { name } of materials) {
      expect(text[name].startsWith('虚构资料，仅供课程练习。'), name).toBe(true);
      expect(text[name], name).not.toMatch(/中转站|API|\bkey\b/i);
      // 第 3 轮用这些关键词核对“站长的要求还在不在”，资料里出现就会误判。
      expect(text[name], name).not.toMatch(/6\s*条|六条|[35三五]\s*天|普通客人|匿名/u);
    }
    const letters = [...text['客人来信'].matchAll(/^第 (\d+) 封：/gm)].map(match => Number(match[1]));
    expect(letters).toEqual(Array.from({ length: letters.length }, (_, at) => at + 1));
    expect(text['客人来信']).toContain(`一共选了 ${letters.length} 封`);
  });
  it('is readable through the real read_webpage tool, with or without a fragment', async () => {
    const base = 'https://course.example/webpage-library/', requested: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => { requested.push(url); return new Response(readFileSync(`${LIBRARY}/${url.slice(base.length)}`, 'utf8'), { headers: { 'content-type': 'application/json' } }); });
    try {
      const tools = createRealIntegrations(createCredentialVault().transport, { webpageLibraryUrl: base }).forRun('session-1', []).tools;
      const context: ExternalCallContext = { sessionId: 'session-1', runId: 'run-1', agentId: 'agent-1', activationId: 'activation-1', signal: new AbortController().signal, limits: { ...INITIAL_LEVEL_LIMITS['call-tools'] }, emitDelta() {}, recordCall() {} };
      for (const material of materials) for (const url of [material.url, `${material.url}#top`]) {
        const result = await tools.invokeTool({ bindingId: 'webpage', kind: 'tool', tool: 'read_webpage', version: READ_WEBPAGE_VERSION, schema: READ_WEBPAGE_DECLARATION.function.parameters }, { bindingId: 'webpage', request: { id: 'tool-1', type: 'function', function: { name: 'read_webpage', arguments: JSON.stringify({ url }) } } }, context);
        if (result.status !== 'success') throw new Error(JSON.stringify(result.error));
        expect(WebpageResultSchema.parse(result.value)).toMatchObject({ requestedUrl: material.url, finalUrl: material.url, title: material.name, textContent: text[material.name] });
        // 工具结果交给模型时只有三项，正文一字不少。
        expect(JSON.parse(projectToolResult(result))).toEqual({ sourceUrl: material.url, title: material.name, textContent: text[material.name] });
      }
      expect(requested.every(url => url.startsWith(base))).toBe(true);
    } finally { vi.unstubAllGlobals(); }
  });
});
