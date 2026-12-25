// 只给测试和 harness 用：第五关第几个任务“接好了”的方案，画布从第四关带过来的样子。
import type { CanvasEditorState, CanvasGraph, DraftSolution, EditorState, SolutionSpec } from '@agent-learning/contracts';
import { canvasExplorationLimits, compileCanvasForExecution } from '../../../../../../packages/authoring/src';
import { fixtureRules } from '../../../../../../packages/authoring/fixtures';
import { createCapabilityRegistry, teachingComponentsForLevel } from '../../../../../../packages/capabilities/src';
import { canvasFixedInput, importBuildLoopExecution, publishedPackages, sessionOpenedPorts, sessionRoundReference, sessionShelf } from '../../../../../../packages/levels/src';
import type { SessionRound } from '../../../../../../packages/levels/src';
import { demoGraph } from '../../../demo/graphs';
import { arrangeCanvas } from '../../sharedcanvas/layout';
import { broughtCards, openSessionCanvas } from '../state';

const registry = createCapabilityRegistry();
export const definitions = registry.listDefinitions();
/** 第四关通关的方案，带进第五关的样子。和 tests/fixtures/level04/solved.ts 一样编译，只是画布用演示那张：那边的夹具要 Node，浏览器里打不开。 */
export function passedLevelFour(): SolutionSpec {
  const limits = canvasExplorationLimits(publishedPackages.find(item => item.level.id === 'build-loop')!.level.challenge.limits);
  const compiled = compileCanvasForExecution(demoGraph('build-loop'), { ...fixtureRules(), limits, availableCapabilities: teachingComponentsForLevel(4).map(item => ({ id: item.kind, version: item.version })) }, registry, { fixedInput: canvasFixedInput('测试'), bindingDescriptions: [{ bindingId: 'model', capabilities: { streaming: 'known', toolCalls: 'known', jsonOutput: 'known' }, diagnostics: [] }] });
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.diagnostics));
  return importBuildLoopExecution(compiled.solution);
}
export const wiredTo = (round: SessionRound): DraftSolution => sessionRoundReference(passedLevelFour(), round);
const STACK = ['input.current', 'input.history', 'system.prompt', 'messages.build'];
/** 第四关通关时存下的那张画布：排过一遍，“上下文组装”收着，系统提示起了名字。 */
export function levelFourCanvas(): { graph: CanvasGraph; editorState: CanvasEditorState } {
  const graph = demoGraph('build-loop'), system = graph.nodes.find(node => node.kind === 'system.prompt')!.id;
  return { graph, editorState: { version: '2.0.0', positions: arrangeCanvas(graph, {}), viewport: { x: 11, y: 22, zoom: 0.7 }, edgeCurves: {}, selectedNodeIds: [], selectedEdgeIds: [], displayNames: { [system]: '站里的规矩' }, groups: [{ id: 'module-context', name: '上下文组装', nodeIds: graph.nodes.filter(node => STACK.includes(node.kind)).map(node => node.id), collapsed: true, module: 'context' }] } };
}
/** 打开第几个任务。cards 不给，就是已经接好；给前一个任务，就是刚进这个任务。 */
export function openRound(round: SessionRound, solution = wiredTo(round)) {
  const fields = { fieldValues: { canvasV2: JSON.parse(JSON.stringify(levelFourCanvas())) } } as Pick<EditorState, 'fieldValues'>, limits = sessionShelf(round);
  return { solution, editorState: openSessionCanvas(solution, fields), session: { limits, from: '第四关', brought: broughtCards(solution, fields, limits), opened: sessionOpenedPorts(solution, round), ...(round === 1 ? { note: '这个任务不用接线。' } : {}) } };
}
