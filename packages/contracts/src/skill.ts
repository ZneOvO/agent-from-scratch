// Skill（第七关起用）：一份 SKILL.md 的格式，和导入、编辑时的检查。
// 只认文字：不执行脚本，不读附带文件。开头里别的字段照原样留着，但不起作用。
// 名称和用途的规则照 Agent Skills 规范（https://agentskills.io/specification.md，2026-12-16 读）；正文和列表的上限是课程自己定的。
// 细案见 docs/plans/browser-only/level-07-spec.md 第三、九节。
import { z } from 'zod';

export const SKILL_LIMITS = Object.freeze({ maxNameCharacters: 64, maxDescriptionCharacters: 1024, maxBodyCharacters: 3000, maxAvailable: 4 });
/** 小写字母、数字和连字符；不以连字符开头或结尾，不连着两个连字符。 */
const NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const count = (text: string): number => [...text].length;

/**
 * 一份 Skill。name 是名称，description 是用途，body 是正文。
 * extra 是 SKILL.md 开头里别的行（license、metadata、allowed-tools 这些），一行一项，原样留着；这里不读它们的意思。
 */
export const SkillSchema = z.strictObject({
  name: z.string().regex(NAME).refine(value => count(value) <= SKILL_LIMITS.maxNameCharacters),
  description: z.string().refine(value => value.trim() === value && value !== '' && !value.includes('\n') && count(value) <= SKILL_LIMITS.maxDescriptionCharacters),
  body: z.string().refine(value => value.trim() === value && value !== '' && count(value) <= SKILL_LIMITS.maxBodyCharacters),
  extra: z.array(z.string().refine(value => !value.includes('\n'))).max(40),
});
export type Skill = z.infer<typeof SkillSchema>;

/** 不收的原因。message 是写给学习者看的中文；line 是 SKILL.md 里的第几行，从 1 数起。 */
export const SKILL_ISSUE = Object.freeze({
  /** 没有用 --- 包起来的开头。 */ frontmatterMissing: 'SKILL_FRONTMATTER_MISSING',
  /** 开头里有一行读不懂。 */ frontmatterUnreadable: 'SKILL_FRONTMATTER_UNREADABLE',
  nameMissing: 'SKILL_NAME_MISSING',
  nameInvalid: 'SKILL_NAME_INVALID',
  nameTooLong: 'SKILL_NAME_TOO_LONG',
  descriptionMissing: 'SKILL_DESCRIPTION_MISSING',
  descriptionTooLong: 'SKILL_DESCRIPTION_TOO_LONG',
  bodyEmpty: 'SKILL_BODY_EMPTY',
  bodyTooLong: 'SKILL_BODY_TOO_LONG',
  /** 可用列表里已经有同名的。 */ nameTaken: 'SKILL_NAME_TAKEN',
  /** 可用列表满了。 */ listFull: 'SKILL_LIST_FULL',
});
export type SkillIssueCode = typeof SKILL_ISSUE[keyof typeof SKILL_ISSUE];
export interface SkillIssue { code: SkillIssueCode; message: string; line?: number }
/** 收下，但要让学习者知道的事。 */
export const SKILL_NOTICE = Object.freeze({
  /** 开头里有 allowed-tools。 */ allowedTools: 'SKILL_ALLOWED_TOOLS_IGNORED',
  /** 正文提到脚本或附带文件。 */ files: 'SKILL_FILES_UNSUPPORTED',
});
export type SkillNoticeCode = typeof SKILL_NOTICE[keyof typeof SKILL_NOTICE];
export interface SkillNotice { code: SkillNoticeCode; message: string }

const issue = (code: SkillIssueCode, message: string, line?: number): SkillIssue => line === undefined ? { code, message } : { code, message, line };
const number = (value: number): string => value.toLocaleString('en-US');

/** 存之前收拾一下：去掉两头的空白，用途里的换行换成空格。编辑框里的文字先过这一步，再查、再存。 */
export function tidySkill(skill: Skill): Skill {
  return { name: skill.name.trim(), description: skill.description.replace(/\s*\n\s*/g, ' ').trim(), body: skill.body.replaceAll('\r\n', '\n').trim(), extra: [...skill.extra] };
}

/** 名称、用途、正文各自合不合规则。导入和编辑都用它。传进来的文字先去掉两头的空白再查。 */
export function checkSkill(skill: Pick<Skill, 'name' | 'description' | 'body'>): SkillIssue[] {
  const issues: SkillIssue[] = [], name = skill.name.trim(), description = skill.description.trim(), body = skill.body.trim();
  if (name === '') issues.push(issue(SKILL_ISSUE.nameMissing, '还没有写名称。'));
  else if (count(name) > SKILL_LIMITS.maxNameCharacters) issues.push(issue(SKILL_ISSUE.nameTooLong, `名称最多 ${SKILL_LIMITS.maxNameCharacters} 个字符。`));
  else if (!NAME.test(name)) issues.push(issue(SKILL_ISSUE.nameInvalid, '名称只能用小写字母、数字和连字符，不能以连字符开头或结尾，也不能连着两个连字符。'));
  if (description === '') issues.push(issue(SKILL_ISSUE.descriptionMissing, '还没有写用途。用途要说清这份 Skill 什么时候用。'));
  else if (count(description) > SKILL_LIMITS.maxDescriptionCharacters) issues.push(issue(SKILL_ISSUE.descriptionTooLong, `用途最多 ${number(SKILL_LIMITS.maxDescriptionCharacters)} 个字符。`));
  if (body === '') issues.push(issue(SKILL_ISSUE.bodyEmpty, '正文是空的。'));
  else if (count(body) > SKILL_LIMITS.maxBodyCharacters) issues.push(issue(SKILL_ISSUE.bodyTooLong, `正文最多 ${number(SKILL_LIMITS.maxBodyCharacters)} 字，现在是 ${number(count(body))} 字。`));
  return issues;
}

/** 收下以后要提醒的事：allowed-tools 不生效；脚本和附带文件不支持。 */
export function skillNotices(skill: Pick<Skill, 'body' | 'extra'>): SkillNotice[] {
  const notices: SkillNotice[] = [];
  if (skill.extra.some(line => /^allowed-tools\s*:/.test(line))) notices.push({ code: SKILL_NOTICE.allowedTools, message: 'allowed-tools 在这里不生效：Skill 不能改权限。' });
  if (/(?:^|[^A-Za-z0-9_-])(?:scripts|references|assets)\//.test(skill.body)) notices.push({ code: SKILL_NOTICE.files, message: '只加载文字，脚本和附带文件不支持。' });
  return notices;
}

/**
 * 能不能放进可用列表：不能重名，最多 4 份。
 * replacing 是正在改的那一份原来的名称；改自己不算重名，也不占新位置。
 */
export function checkSkillList(existing: readonly Pick<Skill, 'name'>[], name: string, replacing?: string): SkillIssue[] {
  const others = existing.filter(skill => skill.name !== replacing);
  if (others.some(skill => skill.name === name)) return [issue(SKILL_ISSUE.nameTaken, `已经有一份叫 ${name} 的 Skill。改个名称，或者先移走旧的。`)];
  if (others.length >= SKILL_LIMITS.maxAvailable) return [issue(SKILL_ISSUE.listFull, `可用列表最多放 ${SKILL_LIMITS.maxAvailable} 份，先移走一份。`)];
  return [];
}

export interface SkillFileResult { skill: Skill | null; issues: SkillIssue[]; notices: SkillNotice[] }

/** 开头里的一个值：带引号的照引号读，不带的去掉两头空白。读不懂（多行写法、列表、对象）返回 null。 */
function scalar(raw: string): string | null {
  const value = raw.trim();
  if (value.startsWith('"')) {
    if (value.length < 2 || !value.endsWith('"')) return null;
    let text = '';
    for (let index = 1; index < value.length - 1; index += 1) {
      const character = value[index]!;
      if (character === '"') return null;
      if (character !== '\\') { text += character; continue; }
      const next = value[index += 1];
      if (index >= value.length - 1 || (next !== '"' && next !== '\\')) return null;
      text += next;
    }
    return text.trim();
  }
  if (value.startsWith("'")) {
    if (value.length < 2 || !value.endsWith("'")) return null;
    const inner = value.slice(1, -1);
    return inner.replaceAll("''", '').includes("'") ? null : inner.replaceAll("''", "'").trim();
  }
  return /^[|>[{&*!%@`]/.test(value) ? null : value;
}

/**
 * 读一份 SKILL.md。开头那一段只认“键: 值”和一层 metadata，不用 YAML 库；写得更复杂的不收，并指出是哪一行。
 * 有 issues 就不收（skill 是 null）；notices 是收下以后的提醒。
 */
export function parseSkillFile(text: string): SkillFileResult {
  const lines = (text.charCodeAt(0) === 0xfeff ? text.slice(1) : text).replaceAll('\r\n', '\n').replaceAll('\r', '\n').split('\n');
  const end = lines[0]?.trimEnd() === '---' ? lines.findIndex((line, index) => index > 0 && line.trimEnd() === '---') : -1;
  if (end < 0) return { skill: null, issues: [issue(SKILL_ISSUE.frontmatterMissing, 'SKILL.md 的开头要有一段用 --- 包起来的内容，里面写 name 和 description。')], notices: [] };
  const unreadable = (index: number): SkillFileResult => ({ skill: null, issues: [issue(SKILL_ISSUE.frontmatterUnreadable, `开头的第 ${index + 1} 行读不懂。这里只认“键: 值”和一层 metadata。`, index + 1)], notices: [] });
  const fields = new Map<string, string>(), extra: string[] = [], seen = new Set<string>();
  let nested = false;
  for (let index = 1; index < end; index += 1) {
    const line = lines[index]!.trimEnd();
    if (line.trim() === '' || line.trimStart().startsWith('#')) continue;
    if (/^\s/.test(line)) {
      // 缩进的行只能跟在 metadata: 后面，而且只有一层“键: 值”。
      if (!nested || !/^ +[A-Za-z0-9_.-]+:\s+\S/.test(line)) return unreadable(index);
      extra.push(line); continue;
    }
    const match = /^([A-Za-z][A-Za-z0-9_-]*):(?:\s+(.*))?$/.exec(line);
    if (!match || seen.has(match[1]!)) return unreadable(index);
    const key = match[1]!, raw = match[2] ?? '';
    seen.add(key); nested = key === 'metadata' && raw === '';
    if (key === 'name' || key === 'description') {
      const value = scalar(raw);
      if (value === null) return unreadable(index);
      fields.set(key, value); continue;
    }
    // 别的字段不读意思，只要是一行“键: 值”就原样留着。metadata 下面要另起缩进的行。
    if (raw === '' ? key !== 'metadata' : key === 'metadata') return unreadable(index);
    extra.push(line);
  }
  const draft = { name: fields.get('name') ?? '', description: fields.get('description') ?? '', body: lines.slice(end + 1).join('\n').trim(), extra };
  const issues = checkSkill(draft).map(found => found.code === SKILL_ISSUE.nameMissing ? issue(found.code, '开头里没有 name。') : found.code === SKILL_ISSUE.descriptionMissing ? issue(found.code, '开头里没有 description。用途要说清这份 Skill 什么时候用。') : found);
  if (issues.length > 0) return { skill: null, issues, notices: [] };
  const skill = SkillSchema.parse(draft);
  return { skill, issues: [], notices: skillNotices(skill) };
}

/** 用途里有这些写法时加引号，免得再读回来读错。 */
const quoted = (value: string): string => /^[\s"'|>[{&*!%@`#-]|: |\s#|\s$/.test(value) ? `"${value.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"` : value;

/** 把一份 Skill 写回 SKILL.md 的样子。parseSkillFile 读回来和原来一样。 */
export function formatSkillFile(skill: Skill): string {
  return ['---', `name: ${skill.name}`, `description: ${quoted(skill.description)}`, ...skill.extra, '---', '', skill.body, ''].join('\n');
}

// ---- 运行时用的部分：一次运行存下的可用列表、清单的写法、read_skill 的结果 ----

/** 一次运行开始时存下的一份 Skill。只留运行用得着的三项；这里不再检查格式，正文读不出来由 read_skill 报错。 */
export const SkillEntrySchema = z.strictObject({ name: z.string(), description: z.string(), body: z.string() });
export type SkillEntry = z.infer<typeof SkillEntrySchema>;
/** 一次运行用的可用列表。运行开始时存一份，中途改 Skill 不影响这次运行。 */
export const SkillSnapshotSchema = z.array(SkillEntrySchema).max(SKILL_LIMITS.maxAvailable);
export type SkillSnapshot = z.infer<typeof SkillSnapshotSchema>;
export function skillSnapshot(skills: readonly Pick<Skill, 'name' | 'description' | 'body'>[]): SkillSnapshot {
  return SkillSnapshotSchema.parse(skills.map(({ name, description, body }) => ({ name, description, body })));
}

/** 清单开头固定的那一句。 */
export const SKILL_LIST_INTRO = '你有下面这些 Skill。这里只有名称和用途。要用哪一份，先用 read_skill 读它的正文，再照正文做。';
/** “Skill 清单”组件接在系统提示后面的文字：只有名称和用途，没有正文。可用列表是空的就什么都不接。 */
export function skillListText(skills: readonly Pick<SkillEntry, 'name' | 'description'>[]): string {
  return skills.length ? [SKILL_LIST_INTRO, ...skills.map(skill => `- ${skill.name}：${skill.description}`)].join('\n') : '';
}
/** 系统提示和清单之间空一行。没接系统提示时只有清单。 */
export function withSkillList(system: string | undefined, skills: readonly Pick<SkillEntry, 'name' | 'description'>[]): string {
  return [system ?? '', skillListText(skills)].filter(part => part !== '').join('\n\n');
}

export const READ_SKILL_TOOL = 'read_skill';
/** read_skill 读到的一份正文。contentDigest 是名称、用途和正文一起算的摘要。 */
export const SkillReadResultSchema = z.strictObject({ skill: z.string().min(1), description: z.string(), body: z.string().min(1), contentDigest: z.string().min(1), callId: z.string().min(1) });
export type SkillReadResult = z.infer<typeof SkillReadResultSchema>;
/** read_skill 的两种读取错误会回传给模型，运行继续。unavailable 是这一关没有可用列表，运行停下。 */
export const SKILL_READ_ERROR = Object.freeze({ notFound: 'SKILL_NOT_FOUND', unreadable: 'SKILL_UNREADABLE', unavailable: 'SKILLS_UNAVAILABLE' });
/** 存着的正文能不能读：不是空的，也没有超过上限。 */
export function skillBodyReadable(body: string): boolean { return body.trim() !== '' && count(body.trim()) <= SKILL_LIMITS.maxBodyCharacters; }
