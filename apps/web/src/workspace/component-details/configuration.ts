import { CANVAS_CURRENT_BUDGET, CANVAS_LEGACY_BUDGET, CanvasBudgetPolicySchema, MAX_MODEL_OUTPUT_TOKENS, type CanvasBudgetPolicy } from '@agent-learning/contracts';
import { CanvasNodeSchema } from '@agent-learning/contracts';
import type { CanvasNode, LimitSpec, ModelBinding } from '@agent-learning/contracts';
import { CanvasModelConfig, CanvasSystemConfig, LoopToolsConfig, stableJson } from '../../../../../packages/capabilities/src';
import type { CanvasDocument } from '../../editor/sharedcanvas/state';
import type { CanvasRunView } from '../canvas-api';
import { modelBinding, newBindingId } from '../../credentials/connection-metadata';
import type { ConnectionSelection } from '../../credentials/connection-metadata';

export type SharedSettingsSection = 'connection' | 'limits' | 'input' | 'tools';
export interface SharedConfigurationSummary {
  /** These are CURRENT values. They never fill missing historical snapshot fields. */
  limits: LimitSpec;
  target: CanvasRunView['target'];
  inputSourceLabel: string;
  toolDeclarationSource: 'shared' | 'instance';
}
export interface ConfigurationDraft {
  displayName: string; systemText: string; maxOutputTokens: string; maxRequests: string;
  requiredCapabilities: string[]; entry: boolean; adoptOutputDefault?: boolean;
}
export interface ConfigurationCommitRequest {
  documentKey: string; nodeId: string;
  budgetPolicy?: { expected: CanvasBudgetPolicy; next: CanvasBudgetPolicy };
  /** Compare these before committing. Background changes must not be overwritten. */
  expected: { node: CanvasNode; displayName: string; entryNodeId: string | null };
  next: { config: CanvasNode['config']; displayName: string; entryNodeId: string | null };
  connection?: { expectedBinding: ModelBinding | null; expectedSelection: ConnectionSelection | null; binding: ModelBinding; selection: ConnectionSelection };
}
export type ConfigurationCommitResult = { ok: true } | { ok: false; message: string };
/** Display names are editor state only. Use this flag for the single store/history commit. */
export function configurationCommitIsSemantic(request: ConfigurationCommitRequest): boolean {
  return Boolean(request.budgetPolicy && request.budgetPolicy.expected !== request.budgetPolicy.next) || stableJson(request.expected.node.config) !== stableJson(request.next.config) || request.expected.entryNodeId !== request.next.entryNodeId || Boolean(request.connection && stableJson(request.connection.expectedBinding) !== stableJson(request.connection.binding));
}
/** Allocate only after an explicit edit. Import supplies its already-targeted candidate id. */
export function withConnectionCommit(document: CanvasDocument, request: ConfigurationCommitRequest, selection: ConnectionSelection, candidateId?: string): ConfigurationCommitRequest {
  const node = request.expected.node, oldId = node.config.bindingId;
  const old = document.graph.bindings.find(binding => binding.bindingId === oldId && binding.kind === 'model');
  const shared = document.graph.nodes.filter(value => value.kind === 'llm.call' && value.config.bindingId === oldId).length > 1;
  const bindingId = shared || !old ? candidateId ?? newBindingId() : old.bindingId;
  if (candidateId && candidateId !== bindingId) throw new Error('导入目标已变化，请重新选择文件。');
  return { ...request, next: { ...request.next, config: { ...request.next.config, bindingId } }, connection: { expectedBinding: old?.kind === 'model' ? structuredClone(old) : null, expectedSelection: typeof oldId === 'string' ? document.connectionSelections?.[oldId] ?? null : null, binding: modelBinding(bindingId, selection.connection), selection: structuredClone(selection) } };
}
export function configurationDraft(document: CanvasDocument, node: CanvasNode): ConfigurationDraft {
  return { displayName: document.editorState.displayNames[node.id] ?? '', systemText: typeof node.config.text === 'string' ? node.config.text : '', maxOutputTokens: String(node.config.maxOutputTokens ?? ''), maxRequests: String(node.config.maxRequests ?? ''), requiredCapabilities: Array.isArray(node.config.requiredCapabilities) ? node.config.requiredCapabilities.filter((value): value is string => typeof value === 'string') : [], entry: document.graph.entryNodeId === node.id };
}
export function configurationRequest(documentKey: string, document: CanvasDocument, node: CanvasNode, draft: ConfigurationDraft, limits: LimitSpec): ConfigurationCommitRequest | string {
  if (draft.displayName.length > 200) return '显示名称不能超过 200 个字符。';
  let config = structuredClone(node.config);
  if (node.kind === 'system.prompt') {
    if ([...draft.systemText].length > limits.maxSystemCodePoints) return `系统提示不能超过 ${limits.maxSystemCodePoints} 个字符。`;
    config = { ...config, text: draft.systemText };
    if (!CanvasSystemConfig.safeParse(config).success) return '系统提示配置无效。';
  }
  if (node.kind === 'llm.call') {
    const maxOutputTokens = Number(draft.maxOutputTokens);
    if (draft.adoptOutputDefault) limits = { ...limits, maxOutputTokens: MAX_MODEL_OUTPUT_TOKENS };
    if (!Number.isInteger(maxOutputTokens) || maxOutputTokens < 1 || maxOutputTokens > limits.maxOutputTokens) return `输出上限需要是 1–${limits.maxOutputTokens} 之间的整数。`;
    config = { ...config, maxOutputTokens, requiredCapabilities: [...draft.requiredCapabilities] };
    if (!CanvasModelConfig.safeParse(config).success) return '模型配置无效；工具定义必须来自输入端口。';
  }
  if (node.kind === 'tools.execute') {
    const maxRequests = Number(draft.maxRequests);
    if (!Number.isInteger(maxRequests) || maxRequests < 1 || maxRequests > 2) return '单次工具请求上限需要是 1–2 之间的整数。';
    config = { ...config, maxRequests };
    if (!LoopToolsConfig.safeParse(config).success) return '工具配置无效，请在工具声明中修正绑定与 schema。';
  }
  if (!CanvasNodeSchema.safeParse({ ...node, config }).success) return '配置含有不允许保存的字段。';
  return { documentKey, nodeId: node.id, ...(draft.adoptOutputDefault ? { budgetPolicy: { expected: document.budgetPolicy ?? CANVAS_LEGACY_BUDGET, next: CANVAS_CURRENT_BUDGET } } : {}), expected: { node: structuredClone(node), displayName: document.editorState.displayNames[node.id] ?? '', entryNodeId: document.graph.entryNodeId }, next: { config, displayName: draft.displayName, entryNodeId: draft.entry ? node.id : document.graph.entryNodeId === node.id ? null : document.graph.entryNodeId } };
}
/** Pure integration helper; the caller performs ONE store/history commit of the returned document. */
export function applyConfigurationCommit(documentKey: string, document: CanvasDocument, request: ConfigurationCommitRequest, locked: boolean): CanvasDocument {
  if (locked) throw new Error('运行中配置只读。');
  if (documentKey !== request.documentKey) throw new Error('工作区已切换，未应用旧配置。');
  const node = document.graph.nodes.find(n => n.id === request.nodeId);
  if (!node || stableJson(node) !== stableJson(request.expected.node) || (document.editorState.displayNames[node.id] ?? '') !== request.expected.displayName || document.graph.entryNodeId !== request.expected.entryNodeId) throw new Error('组件已变化，请重新打开后编辑。');
  if (request.budgetPolicy && ((document.budgetPolicy ?? CANVAS_LEGACY_BUDGET) !== request.budgetPolicy.expected || CanvasBudgetPolicySchema.parse(request.budgetPolicy.next) !== CANVAS_CURRENT_BUDGET)) throw new Error('预算策略已变化，请重新打开组件。');
  const next = CanvasNodeSchema.parse({ ...node, config: request.next.config });
  let bindings = document.graph.bindings;
  let selections = document.connectionSelections;
  if (request.connection) {
    const { expectedBinding, expectedSelection, binding, selection } = request.connection;
    const oldId = node.config.bindingId;
    const old = bindings.find(value => value.bindingId === oldId) ?? null;
    const selected = typeof oldId === 'string' ? selections?.[oldId] ?? null : null;
    if (stableJson(old) !== stableJson(expectedBinding) || stableJson(selected) !== stableJson(expectedSelection)) throw new Error('模型连接或保存项选择已变化，请重新打开组件。');
    if (binding.bindingId !== oldId && bindings.some(value => value.bindingId === binding.bindingId)) throw new Error('新连接身份已被使用，请重新打开组件。');
    bindings = bindings.some(value => value.bindingId === binding.bindingId) ? bindings.map(value => value.bindingId === binding.bindingId ? binding : value) : [...bindings, binding];
    selections = { ...selections, [binding.bindingId]: selection };
    if (binding.bindingId !== oldId && !document.graph.nodes.some(value => value.id !== node.id && value.kind === 'llm.call' && value.config.bindingId === oldId)) {
      bindings = bindings.filter(value => value.bindingId !== oldId);
      if (typeof oldId === 'string') delete selections[oldId];
    }
  }
  return {
    ...document,
    ...(request.budgetPolicy ? { budgetPolicy: request.budgetPolicy.next } : {}),
    graph: { ...document.graph, bindings, nodes: document.graph.nodes.map(n => n.id === node.id ? next : n), entryNodeId: request.next.entryNodeId },
    editorState: { ...document.editorState, displayNames: { ...document.editorState.displayNames, [node.id]: request.next.displayName } },
    ...(selections ? { connectionSelections: selections } : {}),
  };
}
