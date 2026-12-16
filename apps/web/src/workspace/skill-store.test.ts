import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { SKILL_ISSUE } from '@agent-learning/contracts';
import type { Skill } from '@agent-learning/contracts';
import { EXAMPLE_SKILLS } from '../../../../packages/levels/src';
import { SkillStore, SkillStoreError } from './skill-store';

const [notice, faq] = EXAMPLE_SKILLS.map(item => item.skill) as [Skill, Skill];
const own = (name: string, body = '# 自己写的'): Skill => ({ name, description: `${name} 的用途`, body, extra: [] });
const fresh = () => ({ store: new SkillStore(), workspace: crypto.randomUUID() });
const refused = async (work: Promise<unknown>) => { const error = await work.then(() => null, (caught: unknown) => caught); expect(error).toBeInstanceOf(SkillStoreError); return (error as SkillStoreError).issues.map(issue => issue.code); };

describe('可用列表存在浏览器里', () => {
  it('一开始是空的；加进去的按先后排，记得是示例还是导入的', async () => {
    const { store, workspace } = fresh();
    expect(await store.list(workspace)).toEqual([]);
    await store.add(workspace, notice, notice.name); await store.add(workspace, own('my-skill'));
    expect(await store.add(workspace, faq, faq.name)).toEqual(await store.list(workspace));
    expect((await store.list(workspace)).map(item => [item.name, item.origin, item.example])).toEqual([['notice-card', 'example', 'notice-card'], ['my-skill', 'imported', null], ['faq-card', 'example', 'faq-card']]);
    expect((await store.list(workspace))[0]).toMatchObject(notice);
  });
  it('关掉页面再打开还在；别的工作区和别的库看不到', async () => {
    const { store, workspace } = fresh();
    await store.add(workspace, notice, notice.name);
    expect((await new SkillStore().list(workspace)).map(item => item.name)).toEqual(['notice-card']);
    expect(await store.list(crypto.randomUUID())).toEqual([]);
    expect(await new SkillStore(`demo-${crypto.randomUUID()}`).list(workspace)).toEqual([]);
  });
  it('重名不收，第 5 份不收，格式不对不收；不收的时候列表不变', async () => {
    const { store, workspace } = fresh();
    await store.add(workspace, notice, notice.name);
    expect(await refused(store.add(workspace, { ...own('notice-card') }))).toEqual([SKILL_ISSUE.nameTaken]);
    expect(await refused(store.add(workspace, own('Bad Name')))).toEqual([SKILL_ISSUE.nameInvalid]);
    expect(await refused(store.add(workspace, own('empty', '  ')))).toEqual([SKILL_ISSUE.bodyEmpty]);
    for (const name of ['b', 'c', 'd']) await store.add(workspace, own(name));
    expect(await refused(store.add(workspace, own('e')))).toEqual([SKILL_ISSUE.listFull]);
    expect((await store.list(workspace)).map(item => item.name)).toEqual(['notice-card', 'b', 'c', 'd']);
  });
  it('名称、用途、正文都能改，位置不变；改成别人的名称不行；存之前先收拾空白', async () => {
    const { store, workspace } = fresh();
    await store.add(workspace, notice, notice.name); await store.add(workspace, faq, faq.name);
    await store.update(workspace, 'notice-card', { ...notice, name: ' shop-notice ', description: '给店里\n写告示', body: '\n# 改过的正文\n' });
    expect((await store.list(workspace)).map(item => item.name)).toEqual(['shop-notice', 'faq-card']);
    expect((await store.list(workspace))[0]).toEqual({ name: 'shop-notice', description: '给店里 写告示', body: '# 改过的正文', extra: [], origin: 'example', example: 'notice-card' });
    expect(await refused(store.update(workspace, 'shop-notice', { ...notice, name: 'faq-card' }))).toEqual([SKILL_ISSUE.nameTaken]);
    await expect(store.update(workspace, 'gone', notice)).rejects.toThrow('没有这一份');
    expect((await store.list(workspace))[0]!.name).toBe('shop-notice');
  });
  it('满 4 份以后还能改已有的', async () => {
    const { store, workspace } = fresh();
    for (const name of ['a', 'b', 'c', 'd']) await store.add(workspace, own(name));
    expect((await store.update(workspace, 'd', own('d', '# 新正文')))[3]!.body).toBe('# 新正文');
  });
  it('恢复成示例：改过名称和正文的示例回到原样；导入的不能恢复；原来的名称被占了不恢复', async () => {
    const { store, workspace } = fresh();
    await store.add(workspace, notice, notice.name); await store.add(workspace, own('mine'));
    await store.update(workspace, 'notice-card', { ...notice, name: 'changed', body: '# 改坏了' });
    expect((await store.restore(workspace, 'changed', notice))[0]).toEqual({ ...notice, origin: 'example', example: 'notice-card' });
    await expect(store.restore(workspace, 'mine', notice)).rejects.toThrow('没有这一份');
    await store.update(workspace, 'notice-card', { ...notice, name: 'changed' }); await store.add(workspace, own('notice-card'));
    expect(await refused(store.restore(workspace, 'changed', notice))).toEqual([SKILL_ISSUE.nameTaken]);
  });
  it('移走以后能再加；移走不存在的不算错', async () => {
    const { store, workspace } = fresh();
    await store.add(workspace, notice, notice.name);
    expect(await store.remove(workspace, 'notice-card')).toEqual([]); expect(await store.remove(workspace, 'notice-card')).toEqual([]);
    expect((await store.add(workspace, notice, notice.name)).length).toBe(1);
  });
  it('两个窗口同时加，两份都在', async () => {
    const workspace = crypto.randomUUID(), first = new SkillStore(), second = new SkillStore();
    await Promise.all([first.add(workspace, notice, notice.name), second.add(workspace, faq, faq.name)]);
    expect((await first.list(workspace)).map(item => item.name).sort()).toEqual(['faq-card', 'notice-card']);
  });
});
