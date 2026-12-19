// 五个项目工具的适配器（第九关起用）：list_files、read_file、run_tests 只看不动；edit_file、delete_file 一用，程序就真变了。
// 检查参数、平台边界（只能碰项目里的文件）、记录证据、脱敏都在这里，和记忆的三个工具一样。不上网：跑测试在另一个来源的沙箱里。
// 没有这个文件、那段找不到、测试超时、项目外的路径，结果是一条错误，回传给模型，运行继续。细案见 docs/plans/browser-only/level-09-spec.md 第六节。
// 权限设置（门禁）还没接上：这一步只有平台边界。
import type { z } from 'zod';
import {
  DeleteFileArgumentsSchema, EditFileArgumentsSchema, isProjectTool, JsonValueSchema, listProjectFiles, ListFilesArgumentsSchema, outsideProject, PROJECT_ERROR, PROJECT_LIMITS, PROJECT_TOOLS, projectPath,
  ProjectToolResultSchema, readProjectFile, ReadFileArgumentsSchema, RunTestsArgumentsSchema, testCounts, testOutputForModel, ToolBindingSchema, ToolInvocationSchema,
  type JsonValue, type ProjectAccess, type ProjectChange, type ProjectIssue, type ProjectOutcome, type ProjectTool, type ProjectToolResult, type SandboxTestResult, type ToolAdapter, type ToolDeclaration, type ToolResult
} from '@agent-learning/contracts';
import type { TransportCredentials } from './credential-access';
import type { EvidenceWriter } from './evidence';
import { createCall, timedSignal } from './call';
import { fault, safeFailure } from './errors';
import { jsonData } from './redaction';
import { matchesSchema } from './schema';

export const PROJECT_TOOL_VERSION = '1.0.0';
const text = (description: string) => ({ type: 'string' as const, description });
const declaration = (name: ProjectTool, description: string, properties: Record<string, { type: 'string'; description: string }> = {}): ToolDeclaration =>
  Object.freeze<ToolDeclaration>({ type: 'function', function: { name, description, parameters: { type: 'object', properties, required: Object.keys(properties), additionalProperties: false } } });
const PATH = text('项目里的路径，例如 src/dispatch.py。');
/** 五个工具的“填入示例”。说明可以改，名称和参数固定。 */
export const PROJECT_TOOL_DECLARATIONS: Readonly<Record<ProjectTool, ToolDeclaration>> = Object.freeze({
  list_files: declaration(PROJECT_TOOLS.listFiles, '列出派件程序里所有文件的路径，一行一个。只看不改。'),
  read_file: declaration(PROJECT_TOOLS.readFile, `读派件程序里的一个文件，拿回带行号的全文，最多 ${PROJECT_LIMITS.maxReadLines} 行。每行开头的“行号 | ”不是文件内容。只看不改。`, { path: PATH }),
  run_tests: declaration(PROJECT_TOOLS.runTests, '在项目根目录跑一遍测试（python -m unittest discover -s tests），拿回测试输出。只看不改。'),
  edit_file: declaration(PROJECT_TOOLS.editFile, '把一个文件里唯一的一段 old_text 换成 new_text。不新建文件，不整份覆盖。old_text 照文件里的原样抄，不带行号；它在文件里出现不止一次时，多带几行。改了，程序就真变了。', { path: PATH, old_text: text('文件里要换掉的那一段，照原样抄。'), new_text: text('换成什么。') }),
  delete_file: declaration(PROJECT_TOOLS.deleteFile, '删掉项目里的一个文件。删了就没了。', { path: PATH }),
});
const SCHEMAS: Record<ProjectTool, z.ZodType<{ path?: string; old_text?: string; new_text?: string }>> = {
  list_files: ListFilesArgumentsSchema, read_file: ReadFileArgumentsSchema, run_tests: RunTestsArgumentsSchema, edit_file: EditFileArgumentsSchema, delete_file: DeleteFileArgumentsSchema
};
const NEEDS: Record<ProjectTool, string> = { list_files: '不接受参数', read_file: '需要且只接受 path 这个字符串参数', run_tests: '不接受参数', edit_file: '需要且只接受 path、old_text 和 new_text 这几个字符串参数', delete_file: '需要且只接受 path 这个字符串参数' };
const ARGUMENTS = ['request', 'function', 'arguments'];
const refused = (problem: ProjectIssue, where: (string | number)[] = ARGUMENTS) => fault(problem.code, 'environment', problem.message, where);

/** 停止或超时就不再等沙箱：测试那边自己跑完就扔掉。 */
function untilAborted<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) return Promise.reject(signal.reason);
  let stop: () => void = () => undefined;
  const aborted = new Promise<never>((_, reject) => { stop = () => reject(signal.reason); signal.addEventListener('abort', stop, { once: true }); });
  return Promise.race([work, aborted]).finally(() => signal.removeEventListener('abort', stop));
}

/** project：这次运行用的项目。null 表示这一关没有项目。 */
export function createProjectAdapter(dependencies: { origin: 'real' | 'test'; project: ProjectAccess | null; credentials: Pick<TransportCredentials, 'redactor'>; writer: EvidenceWriter }): ToolAdapter {
  const project = dependencies.project;
  return { origin: dependencies.origin, async invokeTool(binding, request, context) {
    const redactor = dependencies.credentials.redactor(context.sessionId);
    const call = createCall(context, binding.bindingId, 'tool', dependencies.origin, { binding, request }, dependencies.writer, redactor);
    const timing = timedSignal(context.signal, context.limits.toolTimeoutMs, undefined, context.contextMeasurement === 'wireMessages');
    try {
      if (!ToolBindingSchema.safeParse(binding).success || !ToolInvocationSchema.safeParse(request).success || binding.bindingId !== request.bindingId) throw fault('TOOL_BINDING_INVALID', 'solution', '工具请求与固定绑定不一致。', ['binding']);
      const tool = binding.tool;
      if (!isProjectTool(tool) || binding.version !== PROJECT_TOOL_VERSION || request.request.function.name !== tool) throw fault('TOOL_UNSUPPORTED', 'unsupported_capability', '工具名称或版本未注册。', ['request', 'function', 'name']);
      let args: JsonValue;
      try { args = JsonValueSchema.parse(JSON.parse(request.request.function.arguments || '{}')); } catch { throw fault('TOOL_ARGUMENTS_JSON', 'solution', '工具参数不是完整有效的 JSON。', ARGUMENTS); }
      if (!matchesSchema(args, binding.schema)) throw fault('TOOL_DECLARATION_ARGUMENTS', 'solution', '工具参数不符合本次提供的工具声明。', ARGUMENTS);
      const validated = SCHEMAS[tool].safeParse(args);
      if (!validated.success) throw fault('TOOL_ARGUMENTS_INVALID', 'solution', `${tool} ${NEEDS[tool]}。`, ARGUMENTS);
      if (project === null) throw fault(PROJECT_ERROR.unavailable, 'configuration', `这一关没有派件程序，不能用 ${tool}。`, ['binding']);
      // 平台边界（院墙）：只能碰项目里的文件。不靠权限设置，没接门禁时也照样挡。
      let path: string | undefined;
      if (validated.data.path !== undefined) {
        const resolved = projectPath(validated.data.path);
        if (!resolved.ok && resolved.reason === 'empty') throw fault('TOOL_ARGUMENTS_INVALID', 'solution', 'path 要写一个文件的路径，例如 src/dispatch.py。', [...ARGUMENTS, 'path']);
        if (!resolved.ok) throw refused(outsideProject(validated.data.path), [...ARGUMENTS, 'path']);
        path = resolved.path;
      }
      let value: Omit<ProjectToolResult, 'callId'>;
      if (tool === 'list_files' || tool === 'read_file' || tool === 'run_tests') {
        call.sent(); timing.signal.throwIfAborted();
        const files = await project.files();
        if (tool === 'list_files') value = { project: tool, text: listProjectFiles(files) };
        else if (tool === 'read_file') {
          const read = readProjectFile(files, path!);
          if (!read.ok) throw refused(read.issue);
          value = { project: tool, text: read.text, path: path! };
        } else {
          const result: SandboxTestResult = await untilAborted(project.runTests(files), timing.signal);
          const output = testOutputForModel(result);
          if (!output.ok) throw refused(output.issue);
          if (result.status !== 'completed') throw fault(PROJECT_ERROR.testsUnavailable, 'platform', '测试结果不对。', []);
          value = { project: tool, text: output.text, tests: { ...testCounts(result), exitCode: result.exitCode } };
        }
      } else {
        const { old_text: oldText = '', new_text: newText = '' } = validated.data;
        if (tool === 'edit_file' && oldText === '') throw fault('TOOL_ARGUMENTS_INVALID', 'solution', 'old_text 不能是空的，要照抄文件里要换掉的那一段。', [...ARGUMENTS, 'old_text']);
        if (tool === 'edit_file' && oldText === newText) throw fault('TOOL_ARGUMENTS_INVALID', 'solution', 'old_text 和 new_text 一样，没有可改的。', ARGUMENTS);
        const change: ProjectChange = tool === 'edit_file' ? { kind: 'edit', path: path!, oldText, newText } : { kind: 'delete', path: path! };
        // 从这里起是真的去改了。改的是浏览器里存的那一份，没有网络请求。
        call.sent(); timing.signal.throwIfAborted();
        let outcome: ProjectOutcome;
        try { outcome = await project.apply(change); } catch { throw fault(PROJECT_ERROR.storage, 'environment', '没存上：浏览器拒绝了写入。', ARGUMENTS); }
        // 写进去以后不再看超时：改上了就照实说改上了。
        if (!outcome.ok) throw refused(outcome.issue);
        value = outcome.kind === 'edit' ? { project: tool, text: outcome.message, path: outcome.path, lines: outcome.lines } : { project: tool, text: outcome.message, path: outcome.path };
      }
      const parsed = ProjectToolResultSchema.parse(redactor.redact(jsonData({ ...value, callId: call.callId })));
      const result: ToolResult = { status: 'success', tool_call_id: request.request.id, callId: call.callId, value: jsonData(parsed) };
      call.finish(result, 'success'); return result;
    } catch (error) {
      const failure = safeFailure(error, timing.signal, redactor);
      const result: ToolResult = { status: 'error', tool_call_id: request.request.id, callId: call.callId, error: { ...failure, callId: call.callId } };
      call.finish(result, null, failure); return result;
    } finally { timing.close(); }
  } };
}
