// 整台电脑共用的排队：不管开了几个工作目录、拆成几份，同时最多跑几套测试。
// vitest.config.ts 的 maxWorkers 只管得住一次运行；几个会话一起跑、或者把一套拆成几份同时跑，还是会把 CPU 占满，测试就开始超时。
import { createServer } from 'node:net';
import type { Server } from 'node:net';
import { availableParallelism } from 'node:os';

/** 一个端口是一张号牌，占住就算拿到。进程退出或者崩了，系统会收回，不会留下没人还的号牌。 */
const FIRST_PORT = 41_990;
/** 一套大约用 3 到 4 个核（两个 worker，端到端还有浏览器），所以每 4 个核一张。TEST_SLOTS 可以改，写 0 就不排队。 */
export const slotCount = (setting = process.env.TEST_SLOTS, cores = availableParallelism()): number => setting !== undefined && /^\d+$/.test(setting) ? Number(setting) : Math.max(1, Math.floor(cores / 4));

const hold = (port: number) => new Promise<Server | null>(resolve => {
  const server = createServer(); server.unref();
  server.once('error', () => resolve(null)); server.listen({ port, host: '127.0.0.1', exclusive: true }, () => resolve(server));
});
/** 等到一张号牌，返回还它的函数。 */
export async function takeSlot(slots: number, options: { firstPort?: number; pollMs?: number; say?: (text: string) => void } = {}): Promise<() => Promise<void>> {
  const { firstPort = FIRST_PORT, pollMs = 1_000, say = text => { process.stderr.write(`${text}\n`); } } = options, since = Date.now();
  for (let tries = 0; ; tries++) {
    for (let index = 0; index < slots; index++) {
      const server = await hold(firstPort + index);
      if (!server) continue;
      if (tries) say(`[排队] 轮到了，等了 ${Math.round((Date.now() - since) / 1000)} 秒。`);
      return () => new Promise(resolve => { server.close(() => resolve()); });
    }
    if (!tries) say(`[排队] 这台电脑上已经有 ${slots} 套测试在跑，等其中一套跑完。不想等就设 TEST_SLOTS=0。`);
    await new Promise(resolve => { setTimeout(resolve, pollMs); });
  }
}
/** 只跑点名的几个文件，很快就完，不排队。 */
export const isSmallRun = (args: readonly string[]): boolean => { const files = args.filter(arg => /\.(?:test|spec)\.[cm]?[jt]sx?(?::\d+)?$/.test(arg)); return files.length > 0 && files.length <= 3; };

/** Vitest 和 Playwright 的 globalSetup 都用它。返回的函数在全部跑完以后执行。 */
export default async function setup(): Promise<(() => Promise<void>) | undefined> {
  const slots = slotCount();
  return slots === 0 || isSmallRun(process.argv.slice(2)) ? undefined : takeSlot(slots);
}
