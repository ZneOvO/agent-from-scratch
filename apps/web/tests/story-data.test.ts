import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { expect, it } from 'vitest';
import { EMPLOYEE_STATES, artwork, employeeFor, knownEmployees } from '../src/story/employees';
import { REACTION_KEYS, SCENE_KEYS, chatFor, reactionFor, sceneFor, seenName } from '../src/story/lines';
import type { ReactionKey } from '../src/story/lines';

it.each([
  ['deepseek-chat', 'deepseek', 'DeepSeek'], ['DeepSeek-V4', 'deepseek', 'DeepSeek'], ['gpt-5.5', 'gpt', 'GPT'], ['openai/GPT-OSS', 'gpt', 'GPT'],
  ['claude-opus-5-5', 'claude', 'Claude'], ['glm-5', 'glm', 'GLM'], ['kimi-k3', 'kimi', 'Kimi'], ['moonshot-v1-8k', 'kimi', 'Kimi'],
  // 两个关键词都有时，表里靠前的算数。
  ['gpt-distill-deepseek', 'deepseek', 'DeepSeek'],
])('%s 是 %s', (model, id, name) => {
  expect(employeeFor(model)).toMatchObject({ id, name, present: true });
});
it('对不上的模型直接用填写的名称；没连接时没人在岗；两种都是剪影', () => {
  expect(employeeFor(' my-model-v2 ')).toMatchObject({ id: null, name: 'my-model-v2', present: true });
  for (const model of [null, '', '  ']) expect(employeeFor(model)).toMatchObject({ id: null, name: '员工', present: false });
  for (const model of ['my-model-v2', null, 'claude-opus-5-5']) expect(artwork(employeeFor(model), 'idle')).toBeNull();
});

it('缺图先退回待机图，再退回剪影；加载失败也一样', () => {
  const employee = { ...employeeFor('deepseek'), frames: { idle: 1, work: 4 } };
  expect(artwork(employee, 'work')).toEqual({ state: 'work', frames: [1, 2, 3, 4].map(n => `/characters/deepseek/deepseek-work-${n}.webp`) });
  expect(artwork(employee, 'full')).toEqual({ state: 'idle', frames: ['/characters/deepseek/deepseek-idle-1.webp'] });
  const broken = new Set(['/characters/deepseek/deepseek-work-3.webp']);
  expect(artwork(employee, 'work', broken)?.state).toBe('idle');
  expect(artwork(employee, 'work', broken.add('/characters/deepseek/deepseek-idle-1.webp'))).toBeNull();
});

it('用到的图都在，都登记了来源，大小在限额内', async () => {
  const root = 'apps/web/public/characters';
  const { assets } = JSON.parse(await readFile(`${root}/manifest.json`, 'utf8')) as { assets: { file: string; employee: string; state: string; bytes: number; sha256: string; source: string }[] };
  const used = knownEmployees().flatMap(employee => EMPLOYEE_STATES.flatMap(state => { const art = artwork(employee, state); return art?.state === state ? art.frames : []; })).map(src => src.replace('/characters/', ''));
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
  for (const employee of [...knownEmployees(), employeeFor('my-model-v2'), employeeFor(null)]) {
    const spoken = [...REACTION_KEYS.map(key => reactionFor(key, employee)!.text), ...employee.chats, ...SCENE_KEYS.flatMap(key => sceneFor(key, employee).steps.flatMap(step => {
      if (step.kind === 'say') return [step.text];
      if (step.kind === 'letter') return [...step.lines];
      expect(step.options.length).toBeLessThanOrEqual(2);
      return step.options.flatMap(option => [option.text, option.reply]);
    }))];
    for (const text of spoken) { expect(text).not.toMatch(/[{}]/); expect([...text].length, text).toBeLessThanOrEqual(30); }
  }
  expect(sceneFor('employee/intro', employeeFor('deepseek')).steps[0]).toEqual({ kind: 'say', text: '站长好！我是 DeepSeek，今天起在驿站上班。' });
  expect(sceneFor('employee/intro', employeeFor('某模型')).steps).toEqual([{ kind: 'say', text: '站长好，我是某模型，今天来驿站上班。' }]);
});

it('两位有图的员工各有 8 句闲聊，没有一句相同；不连着说同一句', () => {
  const [a, b] = [employeeFor('deepseek'), employeeFor('gpt')];
  expect([a.chats.length, b.chats.length]).toEqual([8, 8]);
  expect(new Set([...a.chats, ...b.chats]).size).toBe(16);
  for (const random of [0, .5, .999]) expect(chatFor(a, a.chats[0]!, () => random)).not.toBe(a.chats[0]);
  expect(chatFor(employeeFor('my-model-v2'), null)).toBeNull();
});

it('不认识的键不会被当成台词念出来', () => {
  expect(reactionFor('模型说：我是真的回复' as ReactionKey, employeeFor('gpt'))).toBeNull();
  expect(reactionFor('toString' as ReactionKey, employeeFor('gpt'))).toBeNull();
});

it('自我介绍每位员工各记一次，别的剧情换了员工也只记一次', () => {
  const [a, b] = [employeeFor('deepseek'), employeeFor('gpt')];
  expect(seenName('employee/intro', a)).not.toBe(seenName('employee/intro', b));
  expect(seenName('level-06/opening', a)).toBe(seenName('level-06/opening', b));
});
