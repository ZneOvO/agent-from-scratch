import { openingScreen } from './opening';
import { motionReduced, watchReduceMotion } from './ui/reduce-motion';

/**
 * 首页。文字和图都在 index.html 的 <template id="home">，样子在 styles/home.css。
 * 这里只管动起来：进场、换屏、每屏文字的先后、翻信、小图演一下、员工换动作，还有点进课程的过场。
 * 不用动画库，不碰学习者的存档。
 */
export function showHome(root: HTMLElement): void {
  const template = document.querySelector<HTMLTemplateElement>('#home')!;
  root.append(template.content.cloneNode(true));
  document.documentElement.classList.add('at-home');
  const station = root.querySelector<HTMLElement>('.station')!;
  const still = () => station.hasAttribute('data-still');
  const settle = () => station.toggleAttribute('data-still', motionReduced());
  settle(); watchReduceMotion(settle);

  const [hero, host] = [...station.querySelectorAll<HTMLElement>('.station-whale')].map(box => portrait(box, still));
  const course = courseDownload(template.dataset.courseFiles);
  screens(station, id => {
    if (id === 'start') flyTrail(station, still());
    if (id === 'how') station.querySelectorAll<HTMLElement>('.feature').forEach((feature, index) => setTimeout(() => act(feature), 500 + index * 160));
    if (id === 'begin') void host?.cheer(3200);
  });
  turnScreens([...station.querySelectorAll('.station-screen')], still);
  // 地址里带着 #why 这样的位置：浏览器找它的时候这一页还没放进来，补一次。
  document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'instant' });
  for (const letter of station.querySelectorAll<HTMLButtonElement>('.letter')) turnable(letter);
  for (const feature of station.querySelectorAll<HTMLElement>('.feature')) for (const kind of ['pointerenter', 'click']) feature.addEventListener(kind, () => act(feature));
  for (const door of station.querySelectorAll<HTMLAnchorElement>('.station-door')) {
    const greeter = door.closest('#begin') ? host : hero;
    for (const kind of ['pointerenter', 'focus']) door.addEventListener(kind, () => greeter?.cheer());
    for (const kind of ['pointerleave', 'blur']) door.addEventListener(kind, () => greeter?.rest());
    door.addEventListener('click', event => void leave(event, door, root, course));
  }
  // 从课程按“后退”回来，浏览器可能原样还给这一页，过场还盖在上面。
  addEventListener('pageshow', event => { if (event.persisted) root.querySelector('.opening')?.remove(); });
  // 先让第一屏的图到齐，再趁空下载课程，点进去就不用等。
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  void hero?.ready.then(() => { if (!connection?.saveData) course.start(); });
}

/** 过场放完、课程也下载好了才跳。网页的后退、新标签页打开都还是浏览器原来的样子。 */
async function leave(event: MouseEvent, door: HTMLAnchorElement, root: HTMLElement, course: CourseDownload) {
  if (event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  if (root.querySelector('.opening')) return;
  const opening = openingScreen();
  root.append(opening.element);
  await Promise.all([opening.flyFrom((door.querySelector('svg') ?? door).getBoundingClientRect()), course.settle()]);
  // 等的时候可能已经按了“后退”，过场收掉了，就不再跳。
  if (opening.element.isConnected) location.assign(door.href);
}

/** 提前下载最多等这么久，从开始下载算起；点了入口以后至少再等 3 秒。连接可能卡住了，跳过去以后会重新下载（open-course.ts）。 */
const PATIENCE_MS = 15_000, LEAST_MS = 3_000;
interface CourseDownload { start(): void; settle(): Promise<unknown> }
/**
 * 课程的脚本和样式只下载进浏览器缓存，不执行、不生效。文件名构建时写在模板上（vite.config.ts 的 courseFiles），开发时没有。
 * 要和课程自己加载时用一样的 <link>，不能用 fetch：线上的响应头有 Vary: origin，fetch 不带 Origin，缓存对不上，点进去会再下载一遍。
 * 下载失败不要紧，跳过去还会再要一次。
 */
function courseDownload(files = ''): CourseDownload {
  let started: Promise<unknown> | undefined, since = 0;
  const download = (href: string) => new Promise<void>(done => {
    const link = document.createElement('link');
    if (href.endsWith('.css')) { link.rel = 'stylesheet'; link.media = 'not all'; } else link.rel = 'modulepreload';
    // 不认识 modulepreload 的浏览器不会说“下载完了”，就不等它。
    if (!link.relList.supports(link.rel)) { done(); return; }
    link.crossOrigin = ''; link.fetchPriority = 'low'; link.onload = link.onerror = () => done();
    link.href = href; document.head.append(link);
  });
  const start = () => { if (!started) since = performance.now(); return started ??= Promise.all(files.split(' ').filter(Boolean).map(download)); };
  return { start, settle: () => Promise.race([start(), new Promise(done => setTimeout(done, Math.max(LEAST_MS, since + PATIENCE_MS - performance.now())))]) };
}

/** 哪一屏在正中间，圆点、纸飞机和背景的光跟着走；每一屏第一次露面时叫一声。 */
function screens(station: HTMLElement, arrive: (id: string) => void) {
  const all = [...station.querySelectorAll<HTMLElement>('.station-screen')], dots = [...station.querySelectorAll<HTMLAnchorElement>('.station-dots a')];
  const middle = new IntersectionObserver(entries => {
    const index = all.findIndex(screen => entries.some(entry => entry.isIntersecting && entry.target === screen));
    if (index < 0) return;
    station.dataset.way = index < Number(station.dataset.at) ? 'up' : 'down';
    station.dataset.at = String(index);
    dots.forEach((dot, at) => { if (at === index) dot.setAttribute('aria-current', 'true'); else dot.removeAttribute('aria-current'); });
  }, { rootMargin: '-50% 0px' });
  // data-seen：来过了，卡片只浮上来一次。data-told：这次来的文字已经在放，整屏离开以后拿掉，下次来再放。
  const near = new IntersectionObserver(entries => {
    for (const { isIntersecting, target } of entries) if (isIntersecting) {
      target.toggleAttribute('data-told', true);
      if (!target.hasAttribute('data-seen')) { target.toggleAttribute('data-seen', true); arrive(target.id); }
    }
  }, { rootMargin: '-30% 0px' });
  // 收 1 像素：上下两屏边挨着边也算“碰到”，不收就一直不算离开。
  const gone = new IntersectionObserver(entries => { for (const { isIntersecting, target } of entries) if (!isIntersecting) target.removeAttribute('data-told'); }, { rootMargin: '-1px 0px' });
  for (const screen of all) for (const observer of [middle, near, gone]) observer.observe(screen);
}

/** 换一屏放多久。 */
const TURN_MS = 720;
/** 一动手就有反应，收尾慢慢停稳。 */
const glide = (time: number) => 1 - (1 - time) ** 3.4 * (1 + 2.2 * time);
const KEYS: Readonly<Record<string, 1 | -1>> = { PageDown: 1, ArrowDown: 1, PageUp: -1, ArrowUp: -1 };

/**
 * 滚轮拨一下、按一下翻页键，就换一屏，一口气到位。
 * 滚轮的默认滚动要拦下来：先照常滚、停了再送过去，中间会顿一下；浏览器自带的 scroll-snap 拨一两格又会弹回原位。
 * 拖滚动条、用手指滑、按 Tab 走到别的屏，还是照常滚，停下以后送到整屏。
 * 窗口矮或窄、减少动态效果，就是普通长页，什么都不拦。
 */
function turnScreens(all: readonly Element[], still: () => boolean) {
  const roomy = matchMedia('(min-width: 1000px) and (min-height: 700px)'), active = () => roomy.matches && !still();
  // from：上次停稳在哪一屏。goal：正要去哪一屏。flight：正在换屏就不是 0。
  let from = Math.round(scrollY / innerHeight), goal = from, flight = 0;
  const jump = (top: number) => scrollTo({ top, behavior: 'instant' });
  const fly = (screen: number) => {
    goal = Math.min(Math.max(screen, 0), all.length - 1);
    const start = scrollY, began = performance.now();
    cancelAnimationFrame(flight);
    if (Math.abs(goal * innerHeight - start) < 1) { flight = 0; return; }
    const frame = (now: number) => {
      const time = Math.min(1, Math.max(0, now - began) / TURN_MS);
      jump(start + (goal * innerHeight - start) * glide(time));
      flight = time < 1 ? requestAnimationFrame(frame) : 0;
    };
    flight = requestAnimationFrame(frame);
  };
  /** 往下或往上换一屏。换到半路反悔，就回到出发的那一屏；还朝原来的方向，等这次放完。 */
  const turn = (way: 1 | -1) => {
    const place = scrollY / innerHeight;
    if (flight && Math.sign(goal - place) === way) return;
    fly((way > 0 ? Math.floor(place + .02) : Math.ceil(place - .02)) + way);
  };

  // 触控板松手以后还会送来一长串越来越小的滚动，那不是又拨了一下。鼠标一格一格的，大小都一样。
  let size = 0, at = -Infinity, way: 1 | -1 = 1, armed = false, pushed = 0;
  addEventListener('wheel', event => {
    if (!active() || event.ctrlKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
    event.preventDefault();
    const now = Math.abs(event.deltaY) * (event.deltaMode ? 40 : 1), toward = event.deltaY > 0 ? 1 : -1;
    const notch = now >= 40 && Math.abs(now - size) < 1, fresh = event.timeStamp - at > 220 || toward !== way || notch || now > size * 1.5 + 10;
    if (fresh && !armed) { armed = true; pushed = 0; }
    size = now; at = event.timeStamp; way = toward;
    if (!armed || (pushed += now) < 8) return;
    armed = false; turn(way);
  }, { passive: false });
  addEventListener('keydown', event => {
    const target = event.target instanceof Element ? event.target : null, space = event.key === ' ' && !target?.closest('a, button');
    const toward = space ? event.shiftKey ? -1 : 1 : KEYS[event.key];
    if (!toward || !active() || event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey) return;
    event.preventDefault(); turn(toward);
  });

  // 别的滚法：停下来以后送到整屏，朝哪边滚就送到哪边。浏览器不会说“滚完了”，就停在哪算哪。
  let last = scrollY, down = true;
  addEventListener('scroll', () => { if (scrollY !== last) { down = scrollY > last; last = scrollY; } }, { passive: true });
  addEventListener('scrollend', () => {
    if (flight || !roomy.matches) return;
    const place = scrollY / innerHeight, near = Math.round(place);
    if (Math.abs(place - near) * innerHeight < 2) { from = goal = near; return; }
    if (still()) return;
    const passed = down ? Math.floor(place) : Math.ceil(place);
    // 从停稳的那一屏出发，动一点就算要换；一口气已经过了一屏的，多出来一点不算要再换。
    fly(Math.abs(place - passed) > (Math.abs(place - from) > 1 ? .35 : .04) ? passed + (down ? 1 : -1) : passed);
  });
  addEventListener('resize', () => { if (!active()) return; cancelAnimationFrame(flight); flight = 0; jump(goal * innerHeight); });
}

/** 点一下翻到回信，再点一下翻回来。移上去不翻：换屏的时候鼠标常常正停在信上，会先看到背面。 */
function turnable(letter: HTMLButtonElement) {
  letter.addEventListener('click', () => letter.setAttribute('aria-pressed', String(letter.getAttribute('aria-pressed') !== 'true')));
}

/** 小图从头演一遍。演完停在画好的样子，正在演就不打断。 */
function act(feature: HTMLElement) {
  if (feature.hasAttribute('data-act')) return;
  feature.toggleAttribute('data-act', true);
  setTimeout(() => feature.removeAttribute('data-act'), 1700);
}

/** 纸飞机沿着虚线飞进来，虚线跟着它画出来。飞机的头朝着它飞的方向。 */
function flyTrail(station: HTMLElement, still: boolean) {
  const trail = station.querySelector<SVGPathElement>('.art-trail')!, mask = station.querySelector<SVGPathElement>('.art-reveal')!, plane = station.querySelector<SVGGElement>('.art-plane')!;
  if (still) return;
  const length = trail.getTotalLength(), lasts = 2200;
  let start = 0;
  const frame = (now: number) => {
    start ||= now;
    const time = Math.min(1, (now - start) / lasts), gone = 1 - (1 - time) ** 3;
    const here = trail.getPointAtLength(gone * length), back = trail.getPointAtLength(Math.max(0, gone * length - 2)), ahead = trail.getPointAtLength(Math.min(length, gone * length + 2));
    const heading = Math.atan2(ahead.y - back.y, ahead.x - back.x) * 180 / Math.PI;
    plane.setAttribute('transform', `translate(${here.x} ${here.y}) rotate(${heading + 47})`);
    mask.style.strokeDashoffset = String(1 - gone);
    if (time < 1) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

type Mood = 'work' | 'happy' | 'idle';
/** 每帧停多久，和课程里一样。 */
const FRAME_MS = 260;
/** 理信翻两遍，歇一会儿；别的动作一直循环。 */
const BEATS: Record<Mood, readonly number[]> = { work: [0, 1, 2, 3, 0, 1, 2, 3, 0, 0, 0, 0, 0], happy: [0, 1, 2, 3], idle: [0, 1, 2, 3] };

interface Portrait { ready: Promise<unknown>; cheer(lasts?: number): Promise<void>; rest(): void }
/** 员工的四帧小动作。图没到齐以前先放着原来那张。 */
function portrait(box: HTMLElement, still: () => boolean): Portrait {
  const usual = box.dataset.rest as Mood, loaded = new Map<Mood, Promise<HTMLImageElement[]>>();
  let mood = usual, frames: HTMLImageElement[] = [...box.querySelectorAll('img')], beat = 0, visible = false, timer: ReturnType<typeof setTimeout> | undefined;
  const load = (wanted: Mood) => {
    let images = loaded.get(wanted);
    if (!images) loaded.set(wanted, images = Promise.all([1, 2, 3, 4].map(async number => {
      const image = new Image(560, 560);
      image.alt = ''; image.src = `/characters/whale/whale-${wanted}-${number}.webp`;
      await image.decode();
      return image;
    })));
    return images;
  };
  const draw = () => {
    const now = frames[still() ? 0 : BEATS[mood][beat % BEATS[mood].length]!] ?? frames[0]!;
    if (now.parentNode !== box || box.childElementCount > 1) box.replaceChildren(now);
  };
  const become = async (wanted: Mood) => {
    clearTimeout(timer); mood = wanted;
    // 有一张没下载下来，就留在原来的样子。
    const images = await load(wanted).catch(() => null);
    if (images && mood === wanted) { frames = images; beat = 0; draw(); }
  };
  const ready = new Promise<unknown>(done => {
    new IntersectionObserver(entries => {
      visible = entries.at(-1)!.isIntersecting;
      if (visible && !loaded.has(usual)) void become(usual).then(() => load('happy')).catch(() => null).then(done);
    }, { rootMargin: '30%' }).observe(box);
  });
  setInterval(() => { if (visible && !still() && frames.length > 1) { beat++; draw(); } }, FRAME_MS);
  return {
    ready,
    async cheer(lasts) { await become('happy'); if (lasts && mood === 'happy') timer = setTimeout(() => void become(usual), lasts); },
    rest() { void become(usual); },
  };
}
