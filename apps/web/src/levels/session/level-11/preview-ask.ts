// 演示里“帮我做这一步”替他预演（任务 2 第 1 步）：页面骨架说一声要预演哪一件，帮手页的“预演”听到了，真的把那几样选上、勾上。
// 单独一份，不引别的：任务表、页面骨架、第十关的帮手页都从这里拿。
import type { ProjectTool } from '@agent-learning/contracts';

/** 要预演的一件：哪个帮手、哪样工具、哪个文件、有没有人在旁边。 */
export interface PreviewAsk { readonly helper: string; readonly tool: ProjectTool; readonly path: string; readonly unattended: boolean }
/** 任务 2 第 1 步要试的那一件。 */
export const UNATTENDED_PREVIEW: PreviewAsk = Object.freeze({ helper: '修周报的', tool: 'edit_file', path: 'src/report.py', unattended: true });

const listeners = new Set<(ask: PreviewAsk) => void>();
/** “预演”开着的时候听着，返回的函数用来不听了。 */
export function onPreviewAsk(listener: (ask: PreviewAsk) => void): () => void { listeners.add(listener); return () => { listeners.delete(listener); }; }
/** 替他选上。“预演”没开着就什么都不做。 */
export function askPreview(ask: PreviewAsk): void { for (const listener of listeners) listener(ask); }
