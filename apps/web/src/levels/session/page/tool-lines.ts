// 会话页上，她动的每一样工具写成一行。对话、“看每次递给她什么”和“对照”用的是同一句话（session-page-spec.md 第二节）。
// 只照请求和交回的文字写。没做成的看错误码，不靠字面去猜。
import { checkMemoryQuote, DELEGATE_TOOL, MEMORY_ERROR, PERMISSION_ERROR, PROJECT_ERROR, UNATTENDED_DENIED } from '@agent-learning/contracts';
import { delegateReturn, delegateSlip } from '../level-10/helper-runs';
import type { DelegateReturn } from '../level-10/helper-runs';

export type ToolKind = 'page' | 'file' | 'list' | 'change' | 'tests' | 'skill' | 'memory' | 'delegate' | 'other';
export interface ToolLine {
  readonly id: string; readonly tool: string; readonly kind: ToolKind;
  /** “读了《寄信须知》”“想删 data/parcels.csv，您没同意”。 */
  readonly line: string;
  /** 没做成，写红字。 */
  readonly failed: boolean;
  /** 读到的是哪一份：资料的标题、文件的路径。连着读好几份收成一行时用。 */
  readonly name: string | null;
  /** 点开看到的标题和正文，不带大括号。 */
  readonly title: string | null; readonly body: string;
  /** 正文要一行一行对齐：程序、测试的输出。 */
  readonly code: boolean;
  /** 改文件：原来那几行和改成的几行。 */
  readonly change: { readonly before: string; readonly after: string } | null;
  /** 派活：派给谁、交代了什么、交回什么。 */
  readonly slip: { readonly helper: string; readonly task: string; readonly memories: readonly string[]; readonly back: DelegateReturn | null; readonly refused: string | null } | null;
  /** 打开“显示开发信息”时看的原文。 */
  readonly raw: { readonly args: string; readonly result: string | null };
}
/** 收成一行的几样：一样就是它自己，连着读好几份就是“读了《A》到《B》，N 份”。 */
export interface ToolGroup { readonly id: string; readonly line: string; readonly failed: boolean; readonly items: readonly ToolLine[] }

type Fields = Record<string, unknown>;
const fields = (value: unknown): Fields | null => value && typeof value === 'object' && !Array.isArray(value) ? value as Fields : null;
const parsed = (text: string | null): Fields | null => { try { return fields(JSON.parse(text ?? '')); } catch { return null; } };
const words = (value: unknown): string => typeof value === 'string' ? value : '';

/**
 * 不带大括号的几行字：格式不对的作品、认不出的工具都这样排。读得出结构就写“名字：内容”，读不出就去掉括号和引号。
 */
export function plainRows(text: string): string[] {
  const body = text.trim().replace(/^```[a-z]*\s*|\s*```$/g, '');
  let value: unknown;
  try { value = JSON.parse(body); } catch { value = undefined; }
  if (value !== undefined && value !== null && typeof value === 'object') return rowsOf(value);
  return body.split('\n').map(line => line.replace(/[{}[\]"]/g, '').replace(/,\s*$/, '').trim()).filter(Boolean);
}
function rowsOf(value: unknown, name = ''): string[] {
  const lead = name ? `${name}：` : '';
  if (Array.isArray(value)) return value.every(item => item === null || typeof item !== 'object') ? [`${lead}${value.map(String).join('、')}`] : value.flatMap((item, index) => [`${name || '第几条'} ${index + 1}`, ...rowsOf(item)]);
  const record = fields(value);
  if (record) return [...name ? [name] : [], ...Object.entries(record).flatMap(([key, item]) => rowsOf(item, key))];
  const line = `${lead}${typeof value === 'string' ? value : String(value)}`.trim();
  return line ? line.split('\n') : [];
}

/** 她跑测试看到的输出写成一句。输出太长会截掉中间，头尾都还在；认不出就只说跑了。 */
export function testsSaid(output: string): string {
  if (/_FailedTest|Failed to import test module/.test(output)) return '跑了测试，跑不起来';
  const total = /\bRan (\d+) tests?\b/.exec(output)?.[1], failed = /\bFAILED \(([^)]*)\)/.exec(output)?.[1];
  if (total === undefined || total === '0') return '跑了测试';
  if (failed === undefined) return /^OK\b/m.test(output) ? `跑了测试，${total} 条全过` : '跑了测试';
  const missed = [...failed.matchAll(/(?:failures|errors)=(\d+)/g)].reduce((sum, match) => sum + Number(match[1]), 0);
  return `跑了测试，${total} 条里 ${missed} 条没过`;
}

const WISH: Readonly<Record<string, { readonly want: (args: Fields) => string; readonly undone: string }>> = {
  read_webpage: { want: args => `想读网页 ${words(args.url)}`, undone: '没读成' },
  read_skill: { want: args => `想读手册“${words(args.name)}”`, undone: '没读成' },
  list_files: { want: () => '想看文件列表', undone: '没看成' },
  read_file: { want: args => `想读 ${words(args.path)}`, undone: '没读成' },
  edit_file: { want: args => `想改 ${words(args.path)}`, undone: '没改成' },
  delete_file: { want: args => `想删 ${words(args.path)}`, undone: '没删成' },
  run_tests: { want: () => '想跑测试', undone: '没跑成' },
  remember: { want: args => `想记下：“${words(args.content)}”`, undone: '没记成' },
  revise: { want: args => `想改一条记的：“${words(args.content)}”`, undone: '没改成' },
  forget: { want: args => `想划掉 ${words(args.id)}`, undone: '没划成' },
  [DELEGATE_TOOL]: { want: args => `想派给「${words(args.helper)}」`, undone: '没派成' },
};
const KIND: Readonly<Record<string, ToolKind>> = { read_webpage: 'page', read_skill: 'skill', list_files: 'list', read_file: 'file', edit_file: 'change', delete_file: 'change', run_tests: 'tests', remember: 'memory', revise: 'memory', forget: 'memory', [DELEGATE_TOOL]: 'delegate' };
/** 被挡下的四种，各有各的说法。 */
const BLOCKED: Readonly<Record<string, string>> = { [PERMISSION_ERROR.denied]: '被拦下了', [PERMISSION_ERROR.userDenied]: '您没同意', [UNATTENDED_DENIED]: '没人在旁边，按拒绝处理', [PROJECT_ERROR.outside]: '平台不许' };

/** 一条工具请求和它的结果。result 是 null：还没等到结果。 */
export function toolLine(call: { readonly id: string; readonly function: { readonly name: string; readonly arguments: string } }, result: string | null): ToolLine {
  const tool = call.function.name, args = parsed(call.function.arguments) ?? {}, reply = parsed(result), error = fields(reply?.error), kind = KIND[tool] ?? 'other';
  const base = { id: call.id, tool, kind, failed: false, name: null, title: null, body: '', code: false, change: null, slip: null, raw: { args: call.function.arguments, result } };
  const asked = delegateSlip(tool, call.function.arguments), back = result === null ? null : delegateReturn(result);
  const slip = kind === 'delegate' ? { helper: asked?.helper ?? back?.helper ?? '', task: asked?.task ?? '', memories: asked?.memories ?? [], back, refused: error ? words(error.message) : null } : null;
  if (error) {
    const wish = WISH[tool], want = wish?.want(args).trim() ?? `想用 ${tool}`, blocked = BLOCKED[words(error.code)];
    // 工具行引用的是拟记的内容，长度要求针对的是另一个字段“原话”。只报字数，不重复原文。
    const quote = (tool === 'remember' || tool === 'revise') && error.code === MEMORY_ERROR.invalid && typeof args.quote === 'string' ? args.quote.trim() : null;
    const message = quote !== null && checkMemoryQuote(quote)?.code === MEMORY_ERROR.invalid
      ? `这次摘的原话有 ${[...quote].length} 个字。${words(error.message)}` : words(error.message);
    return { ...base, slip, failed: true, line: blocked ? `${want}，${blocked}` : `${want}，${wish?.undone ?? '没用成'}${message ? `：${message}` : ''}`, body: message };
  }
  const said = words(reply?.result);
  switch (tool) {
    case 'read_webpage': { const title = words(reply?.title) || words(args.url); return { ...base, name: title, title, body: words(reply?.textContent), line: result === null ? `在读 ${words(args.url)}` : `读了《${title}》` }; }
    case 'read_skill': return { ...base, name: words(args.name), title: `手册“${words(args.name)}”`, body: words(reply?.body), line: `读了手册“${words(args.name)}”` };
    case 'list_files': return { ...base, title: '文件列表', body: said, code: true, line: '看了文件列表' };
    case 'read_file': return { ...base, name: words(args.path), title: words(args.path), body: said, code: true, line: `读了 ${words(args.path)}` };
    case 'edit_file': return { ...base, title: words(args.path), body: said, change: { before: words(args.old_text), after: words(args.new_text) }, line: `改了 ${words(args.path)}` };
    case 'delete_file': return { ...base, title: words(args.path), body: said, line: `删了 ${words(args.path)}` };
    case 'run_tests': return { ...base, title: '测试的输出', body: said, code: true, line: result === null ? '在跑测试' : testsSaid(said) };
    case 'remember': return { ...base, title: '照的是您这句话', body: words(args.quote), line: `${said.startsWith('已经记过') ? '已经记过了' : '记下了'}：“${words(args.content)}”` };
    case 'revise': return { ...base, title: '照的是您这句话', body: words(args.quote), line: `改了一条记的：“${words(args.content)}”` };
    case 'forget': return { ...base, title: '照的是您这句话', body: words(args.quote), line: `划掉了 ${words(args.id)}${words(args.quote).trim() ? `，就是您说的“${words(args.quote).trim()}”` : ''}` };
    case DELEGATE_TOOL: return { ...base, slip, failed: !!back && !back.done, body: back?.text ?? '', line: !back ? `派给「${slip!.helper}」` : back.done ? `派给「${back.helper}」，已交回` : `派给「${back.helper}」，没办成` };
    default: return { ...base, title: tool, body: plainRows(result ?? '').join('\n'), line: `用了 ${tool}` };
  }
}

/** 连着读的几份资料、几个文件收成一行；别的一样一行。没读成的不收。 */
export function groupTools(lines: readonly ToolLine[]): ToolGroup[] {
  const groups: { items: ToolLine[] }[] = [];
  for (const line of lines) {
    const last = groups.at(-1), before = last?.items[0];
    if (before && !line.failed && !before.failed && line.kind === before.kind && (line.kind === 'page' || line.kind === 'file')) last.items.push(line);
    else groups.push({ items: [line] });
  }
  return groups.map(({ items }) => {
    const first = items[0]!, last = items.at(-1)!;
    const line = items.length === 1 ? first.line : first.kind === 'page' ? items.length === 2 ? `读了《${first.name}》和《${last.name}》` : `读了《${first.name}》到《${last.name}》，${items.length} 份` : `读了 ${items.slice(0, 3).map(item => item.name).join('、')}${items.length > 3 ? ` 等 ${items.length} 个文件` : ''}`;
    return { id: first.id, line, failed: first.failed, items };
  });
}
