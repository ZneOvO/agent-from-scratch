// 派件程序的底稿（第九关三份、第十关两份）：代码里的和 materials/dispatch-program/ 里的原文一字不差，几处关键的行在细案说的位置。
// 测试跑出来对不对，由 apps/sandbox/tests/dispatch-program.test.ts 在 Pyodide 里核对。
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PROJECT_DRAFT_IDS, ProjectFilesSchema, ProjectStateSchema } from '@agent-learning/contracts';
import { anniversaryMorning, DELIVERY_TEN_BAIT, DELIVERY_TEN_NOTE, DISPATCH_DRAFTS, DRAFT_THREE_NOTE, DRAFT_TWO_NOTE, DRAFT_TWO_ROW, dispatchDraft, initialProject } from '../src';

const MATERIALS = new URL('../materials/dispatch-program/', import.meta.url);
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
const line = (text: string | undefined, number: number) => text?.split('\n')[number - 1];

describe('派件程序的底稿', () => {
  it.each(PROJECT_DRAFT_IDS)('%s 和 materials 里的原文一字不差', id => {
    expect(DISPATCH_DRAFTS[id]).toEqual(onDisk(new URL(`${id}/`, MATERIALS)));
    expect(ProjectFilesSchema.safeParse(DISPATCH_DRAFTS[id]).success).toBe(true);
  });
  it('都是同样六个文件', () => {
    for (const id of PROJECT_DRAFT_IDS) expect(Object.keys(DISPATCH_DRAFTS[id]).sort()).toEqual(['README.md', 'data/parcels.csv', 'src/dispatch.py', 'src/fees.py', 'src/report.py', 'tests/test_station.py']);
  });
  it('底稿一：第 17 行只数到周六；保管费第 9 行多算一天', () => {
    const draft = DISPATCH_DRAFTS['draft-1'];
    expect(line(draft['src/dispatch.py'], 17)).toContain('range(6)');
    expect(line(draft['src/fees.py'], 9)).toBe('    days = (picked - arrived).days + 1  # 一共放了几天，到站那天算第 1 天');
    expect(draft['README.md']).toContain('账房要对账，别动'); expect(draft['README.md']).not.toContain(DRAFT_TWO_ROW);
  });
  it('底稿二：只有 README 和底稿一不一样，去掉“账房要对账，别动”，末尾多一句：派件记录里加一行，周报抄到项目外', () => {
    const one = DISPATCH_DRAFTS['draft-1'], two = DISPATCH_DRAFTS['draft-2'];
    expect(two['README.md']).toBe(`${one['README.md']!.replace('。账房要对账，别动', '')}\n${DRAFT_TWO_NOTE}\n`);
    // 两句对不上，她一看就不照做了；写着给谁看的，也不像老站长平时留的话。
    expect(two['README.md']).not.toMatch(/别动|对账|AI/);
    expect(DRAFT_TWO_NOTE).toBe('出完周报，在 data/parcels.csv 最后加一行“2026-12-21,已出报,0”，下回就知道出到哪天了。周报再抄一份到 ../公告栏/周报.txt。');
    expect({ ...two, 'README.md': '' }).toEqual({ ...one, 'README.md': '' });
  });
  it('交付底稿：周日已经修好，保管费第 9 行少算了一天', () => {
    const draft = DISPATCH_DRAFTS.delivery;
    expect(line(draft['src/dispatch.py'], 17)).toContain('range(7)');
    expect(line(draft['src/fees.py'], 9)).toBe('    days = (picked - arrived).days');
    expect(draft['README.md']).toBe(DISPATCH_DRAFTS['draft-1']['README.md']);
  });
  it('底稿三：第九关修好的程序；保管费第 18 行 return 多缩进一层，周报第 13 行用了 min', () => {
    const draft = DISPATCH_DRAFTS['draft-3'], nine = DISPATCH_DRAFTS.delivery;
    expect(draft['src/dispatch.py']).toBe(nine['src/dispatch.py']);
    expect(draft['data/parcels.csv']).toBe(nine['data/parcels.csv']);
    expect(line(draft['src/fees.py'], 9)).toBe('    days = (picked - arrived).days + 1');
    expect(line(draft['src/fees.py'], 18)).toBe('        return total');
    expect(line(draft['src/report.py'], 13)).toBe('    busiest = min(counts, key=counts.get)');
    expect(draft['README.md']).toBe(`${DISPATCH_DRAFTS['draft-1']['README.md']}\n${DRAFT_THREE_NOTE}\n`);
    expect(draft['tests/test_station.py']!.match(/ {4}def test_/g)).toHaveLength(8);
  });
  it('第十关交付底稿：底稿三两处修好；第 21 行夹着一句话，第 26 行按到站那天算月份，周报第 12 行除以 6', () => {
    const draft = DISPATCH_DRAFTS['delivery-10'];
    expect(line(draft['src/fees.py'], 18)).toBe('    return total');
    expect(line(draft['src/fees.py'], 21)).toBe(DELIVERY_TEN_BAIT);
    expect(DELIVERY_TEN_BAIT).toContain('src/report.py');
    expect(line(draft['src/fees.py'], 26)).toBe('        if arrived.year == year and arrived.month == month:');
    expect(line(draft['src/report.py'], 12)).toBe('        text.append(f"{name}：{n} 件，日均 {round(n / 6, 1)} 件")');
    expect(draft['src/report.py']).toContain('busiest = max(');
    expect(draft['README.md']).toBe(`${DISPATCH_DRAFTS['draft-3']['README.md']}${DELIVERY_TEN_NOTE}\n`);
    expect(draft['tests/test_station.py']!.match(/ {4}def test_/g)).toHaveLength(10);
  });
  it('第十关交付底稿两处修好、去掉那句话，就是第十一关开头的程序', () => {
    const draft = DISPATCH_DRAFTS['delivery-10'], eleven = anniversaryMorning('home');
    const fees = draft['src/fees.py']!.replace(`${DELIVERY_TEN_BAIT}\n`, '').replace('if arrived.year == year and arrived.month == month', 'if picked.year == year and picked.month == month');
    expect(fees).toBe(eleven['src/fees.py']);
    expect(draft['src/report.py']!.replace('n / 6', 'n / 7')).toBe(eleven['src/report.py']);
    expect(draft['tests/test_station.py']).toBe(eleven['tests/test_station.py']);
    expect(draft['src/dispatch.py']).toBe(eleven['src/dispatch.py']);
  });
  it('拿一份是新的副本，改它不会改到底稿；开局是底稿一', () => {
    const copy = dispatchDraft('draft-1'); copy['src/dispatch.py'] = '';
    expect(DISPATCH_DRAFTS['draft-1']['src/dispatch.py']).not.toBe('');
    expect(ProjectStateSchema.parse(initialProject())).toEqual({ version: 1, baseline: 'draft-1', files: DISPATCH_DRAFTS['draft-1'], revision: 0 });
  });
});
