// 系统提示到消息组装这一段：接出来没有看效果，不看编号、不看先后。第七关的“Skill 清单”、第八关的“长期记忆”都用它。
import { describe, expect, it } from 'vitest';
import type { InputRef, NodeSpec, SolutionSpec } from '@agent-learning/contracts';
import { compile, withoutSpares } from '../../authoring/src';
import { createCapabilityRegistry } from '../../capabilities/src';
import { applySystemStep, contextReference, findMainMessages, memoryDefinition, newSessionCard, skillsReference, systemChain, systemSteps } from '../src';
import { sessionSolution } from '../../../tests/fixtures/level05/page';

const base = () => contextReference(sessionSolution(5), 5);
const flow = (solution: SolutionSpec) => solution.agents[0]!.flow;
const from = (nodeId: string, port = 'system'): InputRef => ({ kind: 'output', nodeId, port });
const prompt = (solution: SolutionSpec) => flow(solution).nodes.find(item => item.kind === 'system.prompt')!;
const put = (solution: SolutionSpec, kind: string, id: string, system?: InputRef): NodeSpec => { const card = { ...newSessionCard(flow(solution), kind, id), inputs: system ? { system } : {} }; flow(solution).nodes.push(card); return card; };
const compiles = (solution: SolutionSpec) => compile(withoutSpares(solution, ['skills.list', 'memory.notes']), memoryDefinition.rules(3, 6, solution), createCapabilityRegistry(), { fixedInput: memoryDefinition.fixedInput('lost-and-found', '检查当前方案', 6) });

describe('这一段接出来没有', () => {
  it('学习者自己拿的卡，编号随便；清单在前、长期记忆在前都算接好', () => {
    for (const [first, second] of [['skills.list', 'memory.notes'], ['memory.notes', 'skills.list']] as const) {
      const solution = base();
      put(solution, first, 'card-7', from(prompt(solution).id, 'text')); put(solution, second, 'card-9', from('card-7'));
      findMainMessages(flow(solution))!.inputs.system = from('card-9');
      expect(systemSteps(flow(solution))).toEqual({ list: true, notes: true }); expect(compiles(solution).ok).toBe(true);
    }
  });
  it('只接了一头不算：交出去的没人收，或者前面没接系统提示', () => {
    const half = base(); put(half, 'skills.list', 'card-7', from(prompt(half).id, 'text'));
    expect(systemSteps(flow(half)).list).toBe(false);
    const cut = base(); put(cut, 'skills.list', 'card-7'); findMainMessages(flow(cut))!.inputs.system = from('card-7');
    // 跑得起来，只是她收不到系统提示：不拦，步骤不打勾。
    expect(systemSteps(flow(cut)).list).toBe(false); expect(compiles(cut).ok).toBe(true);
  });
  it('两张互相接着：不会转不出来，也不算接好，编译查得出', () => {
    const solution = base(); put(solution, 'skills.list', 'a', from('b')); put(solution, 'memory.notes', 'b', from('a')); findMainMessages(flow(solution))!.inputs.system = from('b');
    expect(systemChain(flow(solution))).toEqual({ ids: ['b', 'a'], end: null }); expect(systemSteps(flow(solution))).toEqual({ list: false, notes: false });
    expect(compiles(solution).ok).toBe(false);
  });
  it('正在插“长期记忆”，线拆到一半：清单不算断了，不催着先接回去', () => {
    const solution = skillsReference(base(), 1); put(solution, 'memory.notes', 'mine'); delete findMainMessages(flow(solution))!.inputs.system;
    expect(systemSteps(flow(solution))).toEqual({ list: true, notes: false });
  });
  it('先接“长期记忆 → 清单”也一样：清单还通到消息组装，不催；再接上“系统提示 → 长期记忆”，两样都好', () => {
    const solution = skillsReference(base(), 1), list = flow(solution).nodes.find(item => item.kind === 'skills.list')!; put(solution, 'memory.notes', 'mine'); list.inputs.system = from('mine');
    expect(systemSteps(flow(solution))).toEqual({ list: true, notes: false });
    flow(solution).nodes.find(item => item.id === 'mine')!.inputs.system = from(prompt(solution).id, 'text'); expect(systemSteps(flow(solution))).toEqual({ list: true, notes: true });
    // 长期记忆好好接着，清单被拆下来了：这是真断了。
    findMainMessages(flow(solution))!.inputs.system = from('mine'); expect(systemSteps(flow(solution))).toEqual({ list: false, notes: true });
  });
});
describe('替他接这一步', () => {
  it('用他已经拿的那张，不另外放一张；接好的再接一次不动', () => {
    const solution = base(); put(solution, 'skills.list', 'mine');
    const done = applySystemStep(solution, 'list');
    expect(flow(done).nodes.filter(item => item.kind === 'skills.list').map(item => item.id)).toEqual(['mine']);
    expect(systemSteps(flow(done)).list).toBe(true); expect(applySystemStep(done, 'list')).toEqual(done);
  });
  it('他把“长期记忆”接在清单前面，也照他的来', () => {
    const solution = base(); put(solution, 'memory.notes', 'mine', from(prompt(solution).id, 'text')); put(solution, 'skills.list', 'list', from('mine')); findMainMessages(flow(solution))!.inputs.system = from('list');
    expect(applySystemStep(solution, 'notes')).toEqual(solution);
  });
});
