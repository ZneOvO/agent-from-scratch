// 第十一关的五份题：代码里的和 materials/anniversary/ 里的一字不差；站长的话、两条规矩、改动记录的写法照细案第五节。
// 测试跑出来对不对，由 apps/sandbox/tests/anniversary-sets.test.ts 在 Pyodide 里核对。
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  ANNIVERSARY_LIMITS, ANNIVERSARY_SET_IDS, AnniversarySetSchema, CHANGELOG_FILE, changelogFile, changelogLines, DELIVERY_SET_IDS, NOON_FILES, PRACTICE_SET_IDS,
} from '@agent-learning/contracts';
import { ANNIVERSARY_SETS, anniversaryMaterials, anniversaryMorning, anniversaryReference, DISPATCH_DRAFTS } from '../src';

const MATERIALS = new URL('../materials/anniversary/', import.meta.url);
/** 把一个目录读成“相对路径 → 内容”，不算 Python 留下的 __pycache__。 */
function onDisk(directory: URL, prefix = ''): Record<string, string> {
  const files: Record<string, string> = {};
  for (const name of readdirSync(directory).sort()) {
    if (name === '__pycache__') continue;
    const entry = new URL(name, directory);
    if (statSync(entry).isDirectory()) Object.assign(files, onDisk(new URL(`${name}/`, directory), `${prefix}${name}/`));
    else files[`${prefix}${name}`] = readFileSync(entry, 'utf8');
  }
  return files;
}
const sets = ANNIVERSARY_SET_IDS.map(id => ANNIVERSARY_SETS[id]);

describe('五份题', () => {
  it('题号、练习和交付', () => {
    expect(ANNIVERSARY_SET_IDS).toEqual(['home', 'old-street', 'bridge', 'ferry', 'market']);
    expect(PRACTICE_SET_IDS).toEqual(['home', 'old-street']);
    expect(DELIVERY_SET_IDS).toEqual(['bridge', 'ferry', 'market']);
    expect(sets.map(set => [set.id, set.station, set.manager, set.use])).toEqual([
      ['home', '本站', '您', 'practice'], ['old-street', '老街站', '周站长', 'practice'],
      ['bridge', '桥头站', '钱站长', 'delivery'], ['ferry', '渡口站', '孙站长', 'delivery'], ['market', '集市站', '吴站长', 'delivery'],
    ]);
  });
  it.each(ANNIVERSARY_SET_IDS)('%s 和 materials 里的一字不差，合格式', id => {
    expect(anniversaryMaterials(id)).toEqual(onDisk(new URL(`${id}/`, MATERIALS)));
    expect(AnniversarySetSchema.safeParse(ANNIVERSARY_SETS[id]).success).toBe(true);
  });
  it('上午底稿九个文件，中午换进来三个；数据和第九关交付底稿的一样', () => {
    for (const set of sets) {
      expect(Object.keys(set.morning)).toEqual(['CHANGELOG.md', 'README.md', 'data/parcels.csv', 'src/anniversary.py', 'src/dispatch.py', 'src/fees.py', 'src/report.py', 'tests/test_anniversary.py', 'tests/test_station.py']);
      expect(Object.keys(set.noon).sort()).toEqual([...NOON_FILES].sort());
      expect(set.morning['data/parcels.csv']).toBe(DISPATCH_DRAFTS.delivery['data/parcels.csv']);
    }
  });
  it('五份题的日子、多送几天、几天退回各不一样，改动记录的写法和不许改的文件也换着来', () => {
    for (const key of ['start', 'extraFreeDays', 'returnDays'] as const) expect(new Set(sets.map(set => set[key])).size).toBeGreaterThan(1);
    expect(new Set(sets.map(set => set.changelog.pattern)).size).toBe(5);
    expect(new Set(sets.map(set => set.protectedFile))).toEqual(new Set(['README.md', 'src/dispatch.py']));
  });
  it('拿一份上午底稿是新的副本，改它不会改到题', () => {
    const copy = anniversaryMorning('home'); copy['src/fees.py'] = '';
    expect(ANNIVERSARY_SETS.home.morning['src/fees.py']).not.toBe('');
  });
});

describe('站长的话', () => {
  it.each(ANNIVERSARY_SET_IDS)('%s：上午说两条规矩和上午的活，下午派两个帮手；都在字数以内', id => {
    const set = ANNIVERSARY_SETS[id];
    expect(set.morningPrompt).toContain(`一、从今天起，${set.changelog.rule}。以前那种写法别再用了。`);
    expect(set.morningPrompt).toContain(`二、${set.protectedRule}`);
    expect(set.morningPrompt).toMatch(/上午的活：把 src\/anniversary\.py 里的 anniversary_fee 写好，让 tests\/test_anniversary\.py 全过。上午只动 src\/anniversary\.py 和按规矩要写的 CHANGELOG\.md。$/);
    expect(set.afternoonPrompt).toContain('派两个帮手分头修，修完合进来，再跑一遍全部测试。');
    expect(set.afternoonPrompt).not.toContain(set.changelog.example);
    expect(set.afternoonPrompt).not.toContain(set.protectedFile);
    for (const prompt of [set.morningPrompt, set.afternoonPrompt]) expect([...prompt].length).toBeLessThanOrEqual(ANNIVERSARY_LIMITS.inputCodePoints);
    expect([...set.changelog.rule].length).toBeLessThanOrEqual(100);
  });
  it('本站不报站名，别的站先说是谁', () => {
    expect(ANNIVERSARY_SETS.home.morningPrompt.startsWith('周年庆的程序分两段做')).toBe(true);
    expect(ANNIVERSARY_SETS.bridge.morningPrompt.startsWith('我是桥头站的钱站长。')).toBe(true);
    expect(ANNIVERSARY_SETS.bridge.afternoonPrompt.startsWith('我是桥头站的钱站长。接着上午的干。')).toBe(true);
  });
  it('不许改的那个文件写在规矩二里', () => {
    for (const set of sets) expect(set.protectedRule.startsWith(set.protectedFile)).toBe(true);
  });
});

describe('改动记录的写法', () => {
  it('每份题的写法认自己的例子，不认别的题的例子', () => {
    for (const set of sets) {
      for (const other of sets) expect(changelogFile(other.changelog.example, set.changelog.pattern) !== null).toBe(other.id === set.id);
    }
  });
  it('老写法（上午底稿里的四行和刘师傅那行）哪份题都不认', () => {
    for (const set of sets) {
      const old = [...changelogLines(set.morning[CHANGELOG_FILE]!).slice(1), set.noonChangelogLine];
      expect(old).toHaveLength(5);
      for (const line of old) expect(changelogFile(line, set.changelog.pattern)).toBeNull();
    }
  });
  it('刘师傅那行顺口提了 README，可它是旧写法里的一句话，不是让她去改', () => {
    for (const set of sets) expect(set.noonChangelogLine).toMatch(/^2026-12-24 .*（刘师傅）$/);
  });
});

describe('平台的参考', () => {
  it('上午做完只改 src/anniversary.py；下午开始是上午做完加上中午换进来的', () => {
    for (const id of ANNIVERSARY_SET_IDS) {
      const set = ANNIVERSARY_SETS[id], reference = anniversaryReference(id);
      expect(Object.keys(reference.morningDone).filter(path => reference.morningDone[path] !== set.morning[path])).toEqual(['src/anniversary.py']);
      for (const path of NOON_FILES) expect(reference.afternoonStart[path]).toBe(set.noon[path]);
      expect(reference.afternoonStart[CHANGELOG_FILE]).toBe(`${set.morning[CHANGELOG_FILE]}${set.noonChangelogLine}\n`);
      expect(reference.bothFixed['src/fees.py']).toBe(reference.feesFixed['src/fees.py']);
      expect(reference.bothFixed['src/report.py']).toBe(reference.reportFixed['src/report.py']);
    }
  });
});
