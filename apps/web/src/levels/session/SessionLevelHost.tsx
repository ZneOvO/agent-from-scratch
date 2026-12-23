// 把一关会话关卡放进页面：接上可信编译，切到别的关卡时只是藏起来，正在进行的运行不受影响。
import type { ComponentProps } from 'react';
import type { ApiClient } from '@agent-learning/contracts';
import { SessionWorkspace } from './SessionWorkspace';
import { runnableSolution, sessionBudget, sessionBudgetPolicy } from './presentation';

type Props = Omit<ComponentProps<typeof SessionWorkspace>, 'preflight'> & { api: ApiClient };
export function SessionLevelHost({ api, ...props }: Props) {
  const { page, level, controller, services: { credentials } } = props;
  return <div className="session-workspace-host" hidden={!props.active}><SessionWorkspace {...props} preflight={async (current, selectedBindingRefs) => {
    credentials.synchronize((await api.getSession()).credentials);
    const bindingRefs = selectedBindingRefs ?? current.solution.bindings.map(binding => ({ bindingId: binding.bindingId, generation: binding.kind === 'tool' ? 0 : credentials.status(binding.bindingId)?.generation ?? null }));
    const maxModelCalls = sessionBudget(page.definition, current), budgetPolicy = sessionBudgetPolicy(current);
    const response = await controller.compile({ levelVersion: level.version, solution: runnableSolution(page.definition, current), bindingRefs, maxModelCalls, budgetPolicy, currentInput: '检查当前方案的实际配置与接线' });
    return { result: response.result, configuration: response.configuration && response.configurationFingerprint ? { levelId: level.id, levelVersion: level.version, solution: response.configuration.solution, bindingRefs, maxModelCalls, budgetPolicy, configurationFingerprint: response.configurationFingerprint } : null };
  }} /></div>;
}
