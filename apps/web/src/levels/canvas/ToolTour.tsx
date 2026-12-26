import { useEffect } from 'react';
import type { RefObject } from 'react';
import { CoachTour } from '../../ui/Coach';
import type { CoachStop } from '../../ui/Coach';
import { useCoachTour } from '../../ui/coach-tour';

/** “编辑工具定义”窗口的逐栏介绍。文字照抄 docs/plans/browser-only/guide-popups-spec.md 第七节，要改先改那里。key 对应窗口里的 data-coach。 */
const STOPS: readonly CoachStop[] = [
  { key: 'tool-description', title: '工具用途', lines: ['写给模型看的：这个工具能做什么。模型靠它决定要不要用。', '例如：读取一个公开网页，返回标题和正文。'] },
  { key: 'tool-type', title: '网址参数的类型', lines: ['用这个工具时，网址要写成什么样的东西。网址是一段文字，选“字符串”。'] },
  { key: 'tool-required', title: '网址必须填写', lines: ['勾上，模型用这个工具时就一定要写网址。'] },
  { key: 'tool-parameter', title: '网址参数说明', lines: ['告诉模型网址从哪来，例如“从客人的信里取完整的网址”。', '别写死某一个网址，换一封信就用不了。填好点“确认工具定义”。'] },
];
/** 放在窗口标题旁边。还没确认过、第一次打开时自动出；演示和正式模式看过一次就够。 */
export function ToolTour({ dialog, confirmed }: { dialog: RefObject<HTMLElement | null>; confirmed: boolean }) {
  const tour = useCoachTour('tools', false);
  useEffect(() => { if (!confirmed) tour.offer(); }, []);
  useEffect(() => { if (confirmed) tour.finish(); }, [confirmed]);
  // 没点“下一栏”，直接去填别的栏：介绍跟过去。点到、按 Tab 移到都算；有的浏览器点勾选框不给焦点，所以改了也算。
  const open = tour.at !== null, go = tour.go;
  useEffect(() => {
    const window = dialog.current; if (!open || !window) return;
    const follow = ({ target }: Event) => { const key = target instanceof Element ? target.closest('[data-coach]')?.getAttribute('data-coach') : null, at = STOPS.findIndex(stop => stop.key === key); if (at >= 0) go(at); };
    window.addEventListener('focusin', follow); window.addEventListener('change', follow);
    return () => { window.removeEventListener('focusin', follow); window.removeEventListener('change', follow); };
  }, [open]);
  return <><button type="button" className="tool-tour" onClick={tour.replay}>逐栏介绍</button>
    {tour.at !== null && <CoachTour stops={STOPS} at={tour.at} find={key => dialog.current?.querySelector(`[data-coach="${key}"]`) ?? null} go={tour.go} finish={tour.finish} focus={tour.asked} />}</>;
}
