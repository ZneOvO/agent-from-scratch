import { motionReduced } from './ui/reduce-motion';

/** 等过这么久还没打开，补一句为什么慢。 */
const SLOW_MS = 4000;

export interface Opening {
  element: HTMLElement;
  /** 纸飞机从按钮飞到正中间。飞到了才算完。 */
  flyFrom(from: DOMRect): Promise<void>;
  /** 卡住了，正在再要一份。 */
  again(): void;
  /** 等得实在久，请学习者自己决定要不要重来。还在接着等。 */
  offer(): void;
  /** 课程脚本没下载下来。 */
  failed(): void;
}

/**
 * “正在打开课程”这一屏。首页点了按钮盖上它，跳过去以后课程页先放的也是它，两边一个样，看不出换了页面。
 * 课程画出来的时候，React 会把 #root 里原有的东西清掉，不用自己收。
 */
export function openingScreen(): Opening {
  const copy = document.querySelector<HTMLTemplateElement>('#opening')!.content.cloneNode(true) as DocumentFragment;
  const element = copy.querySelector<HTMLElement>('.opening')!, [line, slow, retry] = [element.querySelector('p')!, element.querySelector('small')!, element.querySelector('button')!];
  const plane = element.querySelector<SVGElement>('.opening-plane')!;
  element.toggleAttribute('data-still', motionReduced());
  const timer = setTimeout(() => { slow.hidden = false; }, SLOW_MS);
  retry.addEventListener('click', () => location.reload());
  return {
    element,
    async flyFrom(from) {
      if (motionReduced()) return;
      const to = plane.getBoundingClientRect();
      const x = from.left + from.width / 2 - to.left - to.width / 2, y = from.top + from.height / 2 - to.top - to.height / 2;
      element.animate({ backgroundColor: ['transparent', getComputedStyle(element).backgroundColor] }, { duration: 420, easing: 'ease-out' });
      for (const item of element.querySelectorAll('p, .opening-trail')) item.animate({ opacity: [0, 0, 1] }, { duration: 760 });
      await plane.animate([
        { translate: `${x}px ${y}px`, scale: '.3', rotate: '-24deg' },
        { translate: `${x * .45}px ${y * .45 - 90}px`, scale: '.8', rotate: '-8deg', offset: .5 },
        { translate: '0 0', scale: '1', rotate: '0deg' },
      ], { duration: 760, easing: 'cubic-bezier(.45, .05, .25, 1)' }).finished;
    },
    again() { clearTimeout(timer); slow.textContent = '网络有点慢，正在重新下载'; slow.hidden = false; },
    offer() { clearTimeout(timer); slow.textContent = '还没下载好。可以接着等，也可以再试一次'; slow.hidden = false; retry.hidden = false; },
    failed() {
      clearTimeout(timer);
      line.textContent = '课程没有下载下来。检查一下网络，再试一次';
      slow.hidden = true; retry.hidden = false; element.toggleAttribute('data-still', true);
    },
  };
}
