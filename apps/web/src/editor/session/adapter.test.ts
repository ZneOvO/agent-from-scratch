import { describe, expect, it } from 'vitest';
import { connect, disconnect } from '../session-canvas/connect';
import { applySessionEditorCommand, wiringCommand } from './adapter';
import { fixture, registry, scopeFor, project } from './harness/fixture';
const setup = () => { const solution = fixture(); return { solution, scope: { ...scopeFor(solution,5), definitions:registry.listDefinitions() } }; };
describe('Session command boundary', () => {
  it('round trips data and control edits without filling missing wiring', () => {
    const { solution, scope } = setup();
    const next = disconnect(solution, scope, { nodeId:'saveAnswer', kind:'input', port:'response' });
    const command = wiringCommand(solution,next,scope);
    expect(command.operations).toEqual([{ type:'input', nodeId:'saveAnswer', port:'response', value:null }]);
    expect(applySessionEditorCommand(solution,scope,command)).toEqual(next);
    expect(project(next).ok).toBe(false);
    const restored = connect(next,scope,{ nodeId:'call',kind:'output',port:'response' },{ nodeId:'saveAnswer',kind:'input',port:'response' });
    expect(project(restored).ok).toBe(true);
    const cut = disconnect(solution,scope,{ nodeId:'next',kind:'exit',port:'task' });
    expect(applySessionEditorCommand(solution,scope,wiringCommand(solution,cut,scope))).toEqual(cut);
  });
  it('rejects stale commands, late locks, out-of-round endpoints and illegal types', () => {
    const { solution,scope } = setup();
    const next = disconnect(solution,scope,{ nodeId:'saveAnswer',kind:'input',port:'response' });
    const command = wiringCommand(solution,next,scope);
    expect(() => applySessionEditorCommand(next,scope,command)).toThrow('方案已更新');
    expect(() => applySessionEditorCommand(solution,scope,command,true)).toThrow('锁定');
    expect(() => applySessionEditorCommand(solution,{ ...scope,...scopeFor(solution,1) },command)).toThrow('这一轮不用改');
    expect(() => connect(next,scope,{ nodeId:'load',kind:'output',port:'history' },{ nodeId:'saveAnswer',kind:'input',port:'response' })).toThrow('类型对不上');
  });
  it('rejects hidden changes to model parameters and bindings', () => {
    const { solution,scope } = setup();
    const next = structuredClone(solution);
    next.agents[0]!.flow.nodes.find(n => n.id === 'call')!.config.maxOutputTokens = 1;
    expect(() => wiringCommand(solution,next,scope)).toThrow('参数');
    const other = structuredClone(solution); other.bindings = [];
    expect(() => wiringCommand(solution,other,scope)).toThrow('范围以外');
  });
  it('expands the stored actual component including non-reference node IDs', () => {
    const original = fixture({ composite:true });
    const node = original.agents[0]!.flow.nodes[0]!;
    const actual = registry.getRegistration(node.kind,node.version)!.expand!(node.config);
    expect(actual.flow).toEqual(node.config.flow);
    expect(project(original).ok).toBe(true);
  });
});
