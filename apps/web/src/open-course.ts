import type { Opening } from './opening';

/** 连接有时会卡住不动。过这么久课程还没下载好，就再要一份；两次都不行，再过一会儿请学习者自己决定。 */
export const AGAIN_MS = [15_000, 35_000] as const, OFFER_MS = 50_000;
/** 断线这种马上就失败的，隔这么久再要。 */
const RECONNECT_MS = 1_000;

export interface CourseSource {
  first(): Promise<unknown>;
  /** 第几次再要。开发时没有打包好的文件，就没有这一项，不再要。 */
  again?(number: number): Promise<unknown>;
}

/**
 * 下载并启动课程。原来那次不取消，也许只是慢，谁先到用谁；两份都到也只启动一次（main.tsx 自己管）。
 * 全都失败了才说没下载下来。
 */
export function openCourse(opening: Pick<Opening, 'again' | 'offer' | 'failed'>, source: CourseSource): void {
  const most = source.again ? AGAIN_MS.length + 1 : 1, timers: ReturnType<typeof setTimeout>[] = [];
  let made = 0, running = 0, over = false;
  const finish = () => { over = true; timers.forEach(clearTimeout); };
  const attempt = () => {
    if (over || made >= most) return;
    const number = made++; running++;
    if (number) opening.again();
    (number ? source.again!(number) : source.first()).then(finish, (error: unknown) => {
      running--; console.error(error);
      if (over || running) return;
      if (made < most) timers.push(setTimeout(attempt, RECONNECT_MS)); else { finish(); opening.failed(); }
    });
  };
  attempt();
  for (const wait of AGAIN_MS) timers.push(setTimeout(attempt, wait));
  timers.push(setTimeout(() => { if (!over) opening.offer(); }, OFFER_MS));
}

/**
 * 换个地址再要一份：同一个地址，浏览器会一直等卡住的那次，不会重新发。
 * 样式先到再执行脚本，不然会先闪一下没有样式的页面。`files` 是构建时写在首页模板上的文件名（vite.config.ts 的 courseFiles）。
 */
export async function courseAgain(files: readonly string[], number: number): Promise<void> {
  const fresh = files.map(file => `${file}?again=${number}`), scripts = fresh.filter(file => file.includes('.js?'));
  const link = (rel: string, href: string) => new Promise<void>((done, fail) => {
    const element = document.createElement('link');
    element.rel = rel; element.crossOrigin = ''; element.onload = () => done(); element.onerror = () => fail(new Error(`没下载下来：${href}`));
    element.href = href; document.head.append(element);
  });
  for (const script of scripts) link('modulepreload', script).catch(() => { /* 下面执行的时候会再说一次 */ });
  await Promise.all(fresh.filter(file => !scripts.includes(file)).map(file => link('stylesheet', file)));
  for (const script of scripts) await import(/* @vite-ignore */ script);
}
