import { describe, expect, it } from 'vitest';
import { DEFAULT_PERMISSION_SETTINGS, PERMISSION_EXAMPLE_RULE, TOOL_USE_PERMISSION_VERSION } from '@agent-learning/contracts';
import type { NodeSpec, PermissionSettings } from '@agent-learning/contracts';
import { effectivePermissions, permissionPlacement, withAddedPermissionRules, withPermissionSettings } from '../src';

const settingsNode = (config: unknown = DEFAULT_PERMISSION_SETTINGS, id = 'permissions'): NodeSpec => ({ id, kind: 'tools.permissions', version: '1.0.0', config: structuredClone(config) as NodeSpec['config'], inputs: {} });
const toolUse = (wired: string | null, version = TOOL_USE_PERMISSION_VERSION): NodeSpec => ({ id: 'tool', kind: 'tools.execute', version, config: { bindings: [], maxRequests: 4 }, inputs: { toolRequests: { kind: 'output', nodeId: 'llm', port: 'response' }, ...(wired ? { permissions: { kind: 'output', nodeId: wired, port: 'permissions' } } : {}) } });
const solution = (...nodes: NodeSpec[]) => ({ agents: [{ flow: { nodes } }] });
const autoEdit: PermissionSettings = { mode: 'autoEdit', rules: [structuredClone(PERMISSION_EXAMPLE_RULE)] };

describe('方案里的权限设置', () => {
  it('没有组件：默认完全放行，没接上', () => {
    expect(permissionPlacement(solution(toolUse(null)))).toEqual({ nodeId: null, wired: false, settings: DEFAULT_PERMISSION_SETTINGS, invalid: false });
    expect(effectivePermissions(solution(toolUse(null)))).toBeNull();
  });
  it('放上了但没接到 Tool Use：设置读得到，可运行时不算数', () => {
    const placed = solution(settingsNode(autoEdit), toolUse(null));
    expect(permissionPlacement(placed)).toMatchObject({ nodeId: 'permissions', wired: false, settings: autoEdit });
    expect(effectivePermissions(placed)).toBeNull();
  });
  it('接上了：运行用这份设置；接到旧版 Tool Use 上不算', () => {
    expect(effectivePermissions(solution(settingsNode(autoEdit), toolUse('permissions')))).toEqual(autoEdit);
    expect(permissionPlacement(solution(settingsNode(autoEdit), toolUse('permissions', '2.0.0'))).wired).toBe(false);
  });
  it('两个组件时认接上的那个', () => {
    const placed = solution(settingsNode(DEFAULT_PERMISSION_SETTINGS, 'a'), settingsNode(autoEdit, 'b'), toolUse('b'));
    expect(permissionPlacement(placed)).toMatchObject({ nodeId: 'b', wired: true, settings: autoEdit });
  });
  it('设置写坏了：当作完全放行，标出来，运行不用它', () => {
    const placed = solution(settingsNode({ mode: 'yolo', rules: [] }), toolUse('permissions'));
    expect(permissionPlacement(placed)).toMatchObject({ wired: true, invalid: true, settings: DEFAULT_PERMISSION_SETTINGS });
    expect(effectivePermissions(placed)).toBeNull();
  });
  it('改设置、加规则：不改原来的方案；一样的规则不重复加；满 20 条不再加', () => {
    const placed = solution(settingsNode(), toolUse('permissions'));
    const changed = withPermissionSettings(placed, autoEdit);
    expect(effectivePermissions(changed)).toEqual(autoEdit); expect(effectivePermissions(placed)).toEqual(DEFAULT_PERMISSION_SETTINGS);
    expect(() => withPermissionSettings(placed, { mode: 'bypass', rules: [{ kinds: ['edit'], path: 'tests/*', effect: 'deny' }] })).toThrow();
    const rule = { kinds: ['delete' as const], path: 'data/parcels.csv', effect: 'allow' as const };
    const added = withAddedPermissionRules(changed, [rule]);
    expect(effectivePermissions(added)!.rules).toEqual([PERMISSION_EXAMPLE_RULE, rule]);
    expect(withAddedPermissionRules(added, [rule])).toBe(added);
    const full = withPermissionSettings(placed, { mode: 'autoEdit', rules: Array.from({ length: 20 }, (_, index) => ({ kinds: ['read' as const], path: `f${index}.py`, effect: 'allow' as const })) });
    expect(withAddedPermissionRules(full, [rule])).toBe(full);
    expect(withAddedPermissionRules(solution(toolUse(null)), [rule])).toEqual(solution(toolUse(null)));
  });
});
