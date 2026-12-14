import { callToolsLevel, webpageDeclaration } from '../../../packages/levels/src';
/** Explicit non-sensitive learner-authored configuration used by bounded probes. */
export function toolSolution() {
  const solution = structuredClone(callToolsLevel.starter.template); Object.assign(solution.bindings[0]!, { endpoint: 'https://api.deepseek.com', model: 'deepseek-flash' });
  const definition = webpageDeclaration('读取公开静态网页的标题、正文与来源信息。', '从用户任务中取出的完整公开网页 URL。');
  solution.agents[0]!.flow.nodes.find(node => node.id === 'call')!.config.tools = JSON.parse(JSON.stringify([definition]));
  solution.agents[0]!.flow.nodes.find(node => node.id === 'execute')!.config.bindings = JSON.parse(JSON.stringify([{ name: 'read_webpage', bindingId: 'webpage', parameters: definition.function.parameters }]));
  const binding = solution.bindings[1]!; if (binding.kind === 'tool') binding.schema = definition.function.parameters;
  return solution;
}
