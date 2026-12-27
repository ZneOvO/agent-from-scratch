import { DEFAULT_STAFF, allEmployees, artwork } from './employees';

/**
 * 有人要来应聘了：趁学习者还在接电话线，先把选人窗口要用的图下载好。
 * 先要每人的第 1 帧，再要其余的，网慢的时候也先看得到人。默认选中的那位在说话，所以多要一组。
 * 只下载进浏览器缓存。返回的函数用来停下，不再要后面的。
 */
export function preloadStaff(still: boolean): () => void {
  let stopped = false;
  const frames = allEmployees().map(employee => artwork(employee, employee.id === DEFAULT_STAFF.id ? 'talk' : 'idle')?.frames ?? []);
  const download = (sources: string[]) => Promise.all(sources.map(src => new Promise<void>(done => { const image = new Image(); image.onload = image.onerror = () => done(); image.src = src; })));
  void download(frames.flatMap(list => list.slice(0, 1))).then(() => { if (!stopped && !still) void download(frames.flatMap(list => list.slice(1))); });
  return () => { stopped = true; };
}
