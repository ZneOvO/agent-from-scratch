// 一个模型连接的元数据（不含 key）。格式和桌面版保存的连接一致。
import { z } from 'zod';

export const DesktopConnectionSchema = z.object({
  id: z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/),
  provider: z.string().min(1).max(80), endpoint: z.url().max(2048),
  model: z.string().min(1).max(256), options: z.record(z.string(), z.json()).default({}),
}).strict();
/** 本地后端只比较连接是否相同，不关心选项里具体是什么。 */
export interface LocalConnection { id: string; provider: string; endpoint: string; model: string; options: Record<string, unknown> }
