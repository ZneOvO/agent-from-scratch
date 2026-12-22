import { expect, it } from 'vitest';
import { stepSpot } from './spotlight';
import type { GuideHelp, GuideStep } from './guide';

const step = (help: GuideHelp): GuideStep => ({ id: 'x', text: '', hint: '', help, done: () => false });
it('要打开组件详情的步骤说出是哪种组件、哪一页；别的步骤不圈', () => {
  expect(stepSpot(step({ does: 'open', kind: 'llm.call', tab: 'latest' }))).toEqual({ kind: 'llm.call', tab: 'latest', label: '双击这里，看本轮详情' });
  expect(stepSpot(step({ does: 'open', kind: 'llm.call', tab: 'configuration' }))?.label).toBe('双击这里，打开设置');
  expect(stepSpot(step({ does: 'write', kind: 'system.prompt', text: '' }))).toMatchObject({ kind: 'system.prompt', tab: 'configuration' });
  expect(stepSpot(step({ does: 'connect' }))).toMatchObject({ kind: 'llm.call', tab: 'configuration' });
  expect(stepSpot(step({ does: 'capability', capability: 'tools' }))).toMatchObject({ kind: 'llm.call', tab: 'configuration' });
  for (const help of [{ does: 'run' }, { does: 'add', kinds: ['output'] }, { does: 'tool' }, { does: 'peek', kinds: ['output'] }] as GuideHelp[]) expect(stepSpot(step(help))).toBeNull();
  expect(stepSpot(undefined)).toBeNull();
});
