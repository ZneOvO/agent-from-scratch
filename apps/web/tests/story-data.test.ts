// @vitest-environment jsdom
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { expect, it, vi } from 'vitest';
import { EMPLOYEE_STATES, allEmployees, artwork, employeeFor } from '../src/story/employees';
import type { StaffId } from '../src/story/employees';
import { cleanName, createStaffStore } from '../src/story/staff';
import { REACTION_KEYS, SCENE_KEYS, chatFor, reactionFor, sceneFor } from '../src/story/lines';
import type { ReactionKey } from '../src/story/lines';
import { preloadStaff } from '../src/story/preload';

const named = (id: StaffId, name = '') => employeeFor({ id, name });

it('四位员工，默认名字和性格是定好的；改了名就用新名字，默认名字还记得', () => {
  expect(allEmployees().map(({ id, name, trait }) => [id, name, trait])).toEqual([['whale', 'DeepSeek', '憨厚可爱'], ['dragon', 'GPT', '沉稳冷静'], ['cat', 'Gemini', '调皮活泼'], ['reader', 'Claude', '成熟优雅']]);
  expect(named('cat', '小铃铛')).toMatchObject({ id: 'cat', name: '小铃铛', defaultName: 'Gemini' });
});
it('还没选人时画剪影', () => {
  expect(employeeFor(null)).toMatchObject({ id: null, name: '员工' }); expect(artwork(employeeFor(null), 'idle')).toBeNull();
});
it('名字去掉首尾空格和换行，最多 12 个字符；选择存得住，坏了当没选过，存不了也能用', () => {
  expect([cleanName('  小 \n 铃  '), cleanName('   '), [...cleanName('一二三四五六七八九十一二三四')].length]).toEqual(['小 铃', '', 12]);
  const store = createStaffStore('staff-test'); expect(store.get()).toBeNull();
  let calls = 0; const stop = store.subscribe(() => { calls++; });
  store.set({ id: 'reader', name: ' 阿书 ' }); stop(); store.set({ id: 'reader', name: '阿书' });
  expect(calls).toBe(1); expect(createStaffStore('staff-test').get()).toEqual({ id: 'reader', name: '阿书' }); expect(store.get()).toBe(store.get());
  for (const broken of ['{坏的', '{"id":"toString"}', '[]', '"whale"']) { localStorage.setItem('staff-test', broken); expect(createStaffStore('staff-test').get(), broken).toBeNull(); }
  vi.stubGlobal('localStorage', { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } });
  const blocked = createStaffStore('staff-test'); expect(blocked.get()).toBeNull(); blocked.set({ id: 'cat', name: '' }); expect(blocked.get()).toEqual({ id: 'cat', name: '' });
  vi.unstubAllGlobals();
});

it('缺图先退回待机图，再退回剪影；加载失败也一样', () => {
  const employee = { ...named('whale'), frames: { idle: 1, work: 4 } };
  expect(artwork(employee, 'work')).toEqual({ state: 'work', frames: [1, 2, 3, 4].map(n => `/characters/whale/whale-work-${n}.webp`) });
  expect(artwork(employee, 'full')).toEqual({ state: 'idle', frames: ['/characters/whale/whale-idle-1.webp'] });
  const broken = new Set(['/characters/whale/whale-work-3.webp']);
  expect(artwork(employee, 'work', broken)?.state).toBe('idle');
  expect(artwork(employee, 'work', broken.add('/characters/whale/whale-idle-1.webp'))).toBeNull();
});

it('用到的图都在，都登记了来源，大小在限额内', async () => {
  const root = 'apps/web/public/characters';
  const { assets } = JSON.parse(await readFile(`${root}/manifest.json`, 'utf8')) as { assets: { file: string; employee: string; state: string; bytes: number; sha256: string; source: string }[] };
  const used = allEmployees().flatMap(employee => EMPLOYEE_STATES.flatMap(state => { const art = artwork(employee, state); return art?.state === state ? art.frames : []; })).map(src => src.replace('/characters/', ''));
  expect(assets.map(asset => asset.file).sort()).toEqual([...used].sort());
  const onDisk = (await readdir(root, { recursive: true })).map(name => name.replaceAll('\\', '/')).filter(name => name.endsWith('.webp'));
  expect(onDisk.sort()).toEqual([...used].sort());
  const total = (items: typeof assets) => items.reduce((sum, asset) => sum + asset.bytes, 0);
  for (const asset of assets) {
    const bytes = await readFile(`${root}/${asset.file}`);
    expect([asset.bytes, asset.sha256], asset.file).toEqual([bytes.length, createHash('sha256').update(bytes).digest('hex')]);
    expect(asset.source, asset.file).not.toBe('');
    expect(total(assets.filter(item => item.employee === asset.employee && item.state === asset.state))).toBeLessThanOrEqual(300 * 1024);
    expect(total(assets.filter(item => item.employee === asset.employee))).toBeLessThanOrEqual(2 * 1024 * 1024);
  }
});

it('台词守规矩：一句不超过 30 个字，名字都换好了，回话最多两个选项', () => {
  for (const employee of [...allEmployees(), named('whale', '小鲸'), employeeFor(null)]) {
    const spoken = [...REACTION_KEYS.map(key => reactionFor(key, employee)!.text), ...employee.chats, employee.ring, ...SCENE_KEYS.flatMap(key => sceneFor(key, employee).steps.flatMap(step => {
      if (step.kind === 'say') return [step.text];
      if (step.kind === 'letter') return [...step.lines];
      expect(step.options.length).toBeLessThanOrEqual(2);
      return step.options.flatMap(option => [option.text, option.reply]);
    }))];
    for (const text of spoken) { expect(text).not.toMatch(/[{}]/); expect([...text].length, text).toBeLessThanOrEqual(30); }
  }
  const intro = (name: string) => sceneFor('employee/intro', named('whale', name));
  // 汉字和英文名字挨着要空一格，标点前后不空。
  expect([intro('').title, intro('小鲸').title]).toEqual(['认识一下 DeepSeek', '认识一下小鲸']);
  expect([intro('').steps[0], intro('小鲸').steps[0]]).toEqual([{ kind: 'say', text: '站长好！我是 DeepSeek，往后这根线归我接。' }, { kind: 'say', text: '站长好！我是小鲸，往后这根线归我接。' }]);
});
it('每个人的自我介绍都说了两件事：每通电话都是新的；第一通要站长打过来', () => {
  for (const { name, intro } of allEmployees()) { expect(intro.join(''), name).toMatch(/每通电话都(?:像头一回|是新的)|电话一放下/); expect(intro.at(-1), name).toMatch(/^第一通/); }
});

it('四位员工各有 8 句闲聊，没有一句相同；不连着说同一句', () => {
  const all = allEmployees(), chats = all.flatMap(item => item.chats), [first] = all;
  expect(all.map(item => item.chats.length)).toEqual([8, 8, 8, 8]); expect(new Set(chats).size).toBe(32);
  for (const random of [0, .5, .999]) expect(chatFor(first!, first!.chats[0]!, () => random)).not.toBe(first!.chats[0]);
  expect(chatFor(employeeFor(null), null)).toBeNull();
});

it('不认识的键不会被当成台词念出来', () => {
  expect(reactionFor('模型说：我是真的回复' as ReactionKey, named('dragon'))).toBeNull();
  expect(reactionFor('toString' as ReactionKey, named('dragon'))).toBeNull();
});

it('提前下载选人窗口的图：先要每人的第 1 帧，到了再要其余的；默认那位在说话', async () => {
  const asked: { src: string; onload(): void }[] = [], names = () => asked.map(image => image.src.split('/').at(-1)!.replace('.webp', ''));
  vi.stubGlobal('Image', class { src = ''; onload = () => {}; constructor() { asked.push(this); } });
  preloadStaff(false); expect(names()).toEqual(['whale-talk-1', 'dragon-idle-1', 'cat-idle-1', 'reader-idle-1']);
  asked.forEach(image => image.onload()); await vi.waitFor(() => expect(asked).toHaveLength(16)); expect(new Set(names()).size).toBe(16);
  // 选好人了就停下；减少动态效果时只用得到第 1 帧。
  for (const start of [() => preloadStaff(false)(), () => { preloadStaff(true); }]) { asked.length = 0; start(); asked.forEach(image => image.onload()); await new Promise(done => setTimeout(done, 5)); expect(asked).toHaveLength(4); }
  vi.unstubAllGlobals();
});
