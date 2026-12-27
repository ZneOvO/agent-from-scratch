// 演示里“帮我做这一步”，有三样要开着的那一页自己动手：把“上下文”前后翻一次（第六、七关），在“预演”里选上一件（第九到十一关），在交付页点开一份记录（第十一关）。
// 页面骨架说一声，开着的那一页听到了，真的替他翻、选上、点开。单独一份，不引别的：页面骨架和几关的页都从这里拿。
import type { ProjectTool } from '@agent-learning/contracts';

/** 说一声、听着的一条线。一个工作区一条：几关的页面同时挂着，看不见的那关不能跟着动。 */
export interface AskLine<T> {
  /** 说一声。那一页没开着就什么都不做。 */
  ask(value: T): void;
  /** 那一页开着的时候听着，返回的函数用来不听了。 */
  listen(listener: (value: T) => void): () => void;
}
export function askLine<T>(): AskLine<T> {
  const listeners = new Set<(value: T) => void>();
  return { ask: value => { for (const listener of listeners) listener(value); }, listen: listener => { listeners.add(listener); return () => { listeners.delete(listener); }; } };
}

/** 要预演的一件：哪样工具、哪个文件；第十关起还有哪个帮手，第十一关还有是不是没人在旁边。 */
export interface PreviewAsk { readonly helper?: string; readonly tool: ProjectTool; readonly path: string; readonly unattended: boolean }
/** 步骤上写着要预演的一件（guide.ts 的 previewKey 写出来的），读回是哪一件。 */
export function previewAsk(key: string): PreviewAsk {
  const [, helper, tool, path, alone] = /^(?:(.+)：)?(\S+) (.*?)(，没人在旁边)?$/.exec(key)!;
  return { ...helper === undefined ? {} : { helper }, tool: tool as ProjectTool, path: path!, unattended: alone !== undefined };
}
/** “上下文”翻到哪：first 是头一次；back 是从最后那次往前一次，不管他翻到哪了；next 是再往后一次。 */
export type TurnAsk = 'first' | 'back' | 'next';
/** 要预演好几件、翻好几次的，每下停多久（毫秒），看得清再接着来。 */
export const HELP_STAY_MS = 1200;
