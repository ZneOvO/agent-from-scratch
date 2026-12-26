// @vitest-environment jsdom
// 第五关和模块有关的步骤，整张页面上照学习者的做法走（docs/plans/learner-experience/modules-tasks.md 第五节“第五关”）。
// 接线、收成模块一步也不点“帮我做这一步”；先跑一次、再跑一次这些和模块没关系的才点。回复是演示里预设好的，别的和学习者看到的一样。
// 故意做错的几处：“保存会话”拿在了外面还接完了、忘了接“工具结果”、收“答复处理”时少选、多选、选错一张、把整张“工具执行”也选上。
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import { press } from './demo-walk';
import { announce, back, bar, card, collect, enter, find, help, lit, notice, onward, open, ringed, shown, step, take, through, wire } from './modules-walk';

const COLLECT = '把回信以后的几样收成一个模块';
/** 眼前这一步写着的提示，和“卡住了”里的话。 */
const now = () => find('.guide-steps > li[data-state=now]')!, hint = () => now().querySelector('p')!.textContent!, stuck = () => now().querySelector('details')!.textContent!;
const idle = () => waitFor(() => expect(screen.getAllByRole('button', { name: '帮我做这一步' })[0]!.hasAttribute('disabled')).toBe(false));
const wiring = async () => { fireEvent.click(screen.getByRole('tab', { name: /^接线/ })); await waitFor(() => expect(find('.session-wiring .canvas-node')).toBeTruthy()); };
/** 下一个任务，一路点到写着 first 的那一步，翻到接线页。 */
const task = async (title: string, first: string) => { await press(`下一个任务：${title}`); await waitFor(() => expect(announce()).not.toContain('这个任务做完了'), { timeout: 20_000 }); await through(first); await wiring(); };
const id = (kind: string) => shown().find(item => item.startsWith(kind))!;
/** 第四关一路点“帮我做这一步”，从完成页进第五关，不刷新。 */
async function throughFour() {
  open('build-loop'); await through('导入 完成'); await onward('导入', '下一个任务：看完再回'); await through('接执行线'); fireEvent.click(within(await screen.findByRole('dialog', { name: '数据线和执行线' })).getByRole('button', { name: '知道了' }));
  await through('任务 1 完成'); await onward('任务 1', '下一个任务：查完再查'); await through('任务 2 完成'); await onward('任务 2', '下一个任务：顺着查到底'); await through('收好信'); await help('收好信');
  const over = await screen.findByRole('dialog', { name: '这一关通关了' }, { timeout: 20_000 }); await waitFor(() => expect(document.querySelectorAll<HTMLButtonElement>('.course-level')[4]!.disabled).toBe(false), { timeout: 20_000 }); fireEvent.click(within(over).getByRole('button', { name: '进入第五关' }));
  await screen.findByRole('region', { name: '第五关工作区' }, { timeout: 30_000 }); await waitFor(() => expect(announce()).not.toBe(''), { timeout: 30_000 }); await through();
}

it('从第四关的完成页进来，自己动手接完五个任务：提示说清进哪个模块、哪条路在外面，做错了走得回来，最后收成“答复处理”', async () => {
  await throughFour();
  // 任务 2：新露出来的“原始响应”闪着；提示叫他进“工具执行”。第一次里外各接一段：先亮外面那一段的两个口，这时候不圈“双击进去”（第七轮走查第 13、24 条）。
  await task('记进登记簿', '资料取回来，先记一笔'); expect(hint()).toBe('进到“工具执行”里改。她说的话和取回来的资料，都要记。她说的话在外面：从外面接到模块上，再在里面接一段。'); expect(stuck()).toContain('里面那张“更新本轮上下文”做完，现在直接去“再转一圈”。');
  await waitFor(() => expect(card('module-tools').querySelector('.canvas-port[data-fresh=true]')?.textContent).toContain('原始响应')); expect(ringed()).toEqual([]); expect(lit()).toEqual(['call 输出 response', '工具执行 输入 原始响应']);
  // 拿在了外面，还照着外面的口接完了：步骤不打勾，说清为什么，收进去接着用，接过的线都在。
  const history = id('history-loop'), branch = id('branch-tools'), save = await take('session.save'); wire('工具执行 输出 再转一圈', `${save} 输入 enter`); wire(`${save} 输出 next`, `${history} 输入 repeat`); wire('call 输出 response', `${save} 输入 response`); await idle();
  expect(announce()).toContain('资料取回来，先记一笔'); expect(stuck()).toContain('“保存会话”拿在了外面。取回来的资料在“工具执行”里面，外面拿不到'); fireEvent.click(find('.canvas-join[data-asked="true"]')!); await waitFor(() => expect(shown()).not.toContain(save)); expect(card('module-tools').textContent).not.toContain('还没');
  // 忘了“工具结果”：说得出差的是它。接上就打勾，人在里面，叫他先回到上一层。
  enter('tools'); expect(stuck()).toContain('取回来的资料也要记：Tool Use 的“工具结果”，在里面接给它。'); wire('tool 输出 results', `${save} 输入 results`); await step('回信寄出去之前，也记一笔'); expect(lit()).toEqual([]); expect(hint()).toBe('这条路在外面接。'); await waitFor(() => expect(bar()).toContain('接下来在外面，先回到上一层')); back();
  const answer = await take('session.save'); wire(`${branch} 输出 false`, `${answer} 输入 enter`); wire(`${answer} 输出 next`, 'output 输入 enter'); wire('call 输出 response', `${answer} 输入 response`); await step('再在 A 上跑一次，看看登记簿'); await through();
  // 任务 3：在“上下文组装”里拿、里面接。
  await task('接着上次办', '把登记簿里的对话递给她'); expect(hint()).toBe('进到“上下文组装”里改。和第二关递聊天记录是同一个地方。'); expect(ringed()).toEqual(['module-context：双击进去']);
  enter('context'); const load = await take('session.load'); wire(`${load} 输出 history`, 'compose 输入 history'); await step('再在 A 上跑一次，和刚才比一比'); await through();
  // 任务 4：取资料那条在里面，回信那条在外面。
  await task('客人补一句', '资料记好以后，看看客人有没有补一句'); expect(hint()).toContain('进到“工具执行”里改。'); enter('tools'); const read = await take('session.readSupplements'), more = await take('round.append');
  wire(`${save} 输出 next`, `${read} 输入 enter`); wire(`${read} 输出 take`, `${more} 输入 enter`); wire(`${read} 输出 supplements`, `${more} 输入 content`); wire(`${more} 输出 next`, '输出块 再转一圈'); wire(`${read} 输出 empty`, '输出块 再转一圈');
  await step('回信记好以后，也看一眼'); expect(hint()).toBe('这条路在外面接。没有就寄出去。有就先别寄，加进去，再转一圈。'); back(); const look = await take('session.readSupplements'), add = await take('round.append');
  wire(`${answer} 输出 next`, `${look} 输入 enter`); wire(`${look} 输出 take`, `${add} 输入 enter`); wire(`${look} 输出 supplements`, `${add} 输入 content`); wire(`${add} 输出 next`, `${history} 输入 repeat`); wire(`${look} 输出 empty`, 'output 输入 enter'); await step('再在 A 上跑一次，再补一句'); await through();
  // 任务 5：在外面接好“检查下一任务”，才轮到收。
  await task('再排一件', '寄出去之前，看看还有没有在排队的事'); expect(hint()).toBe('有没有，这一封都照样寄出去。'); const next = await take('session.nextTask');
  wire(`${look} 输出 empty`, `${next} 输入 enter`); wire('call 输出 response', `${next} 输入 response`); wire(`${next} 输出 task`, 'output 输入 enter'); wire(`${next} 输出 empty`, 'output 输入 enter');
  await step(COLLECT); expect(hint()).toBe('存下、看补充、看排队的，都是她说完以后的事。它叫“答复处理”。'); fireEvent.click(find('.react-flow__pane')!); await waitFor(() => expect(ringed().sort()).toEqual([answer, look, add, next].map(item => `${item}：按住 Shift 点它`).sort()));
  // 少一样、多一样、选错一张，都说得出是哪张、为什么；什么都没动，改一下再点。
  const said = shown().find(item => item.startsWith('round-append') && item !== add)!;
  collect(answer, look, next); expect(notice()).toBe('还差“更新本轮上下文”：它把客人补的话带回去，也是这件事。'); collect(answer, look, add, next, 'output'); expect(notice()).toBe('“实际输出”把结果交出去，不管处理答复，留在外面。');
  collect(answer, look, add, next, 'module-tools'); expect(notice()).toBe('“工具执行”已经是一个模块了，不用选它。');
  collect(answer, look, next, said); expect(notice()).toBe('有一张“更新本轮上下文”选错了：它记的是模型说的话，留在外面；要选的是把客人补的话带回去的那张。'); expect(announce()).toContain(COLLECT); expect(shown()).not.toContain('module-answer');
  collect(answer, look, add, next); expect(notice()).toContain('已收成“答复处理”，里面有 4 样'); expect(card('module-answer').textContent).not.toContain('还没'); await step('再在 A 上跑一次练习卷，再排一次自测卷'); await through(); expect(announce()).toContain('这个任务做完了');
}, 300_000);

it('不收“答复处理”，A 跑完了也进不了下一个任务，说清只差它；撤销了要再收一次；收好就能交付，带着三个模块进第六关', async () => {
  open('session-control'); await waitFor(() => expect(announce()).not.toBe(''), { timeout: 30_000 }); await through();
  for (const title of ['记进登记簿', '接着上次办', '客人补一句']) { await press(`下一个任务：${title}`); await waitFor(() => expect(announce()).not.toContain('这个任务做完了'), { timeout: 20_000 }); await through(); }
  await task('再排一件', COLLECT); expect(screen.queryByRole('button', { name: '跳过这一步' })).toBeNull();
  // 收了又撤销：这一步退回没做。
  await idle(); const four = shown().filter(item => /^(session-|round-append)/.test(item)); expect(four).toHaveLength(4); collect(...four); await step('再在 A 上跑一次练习卷'); await idle(); fireEvent.click(find('[aria-label="撤销"]')!); await step(COLLECT); expect(shown()).not.toContain('module-answer');
  // 不收，自己去把 A 跑了：那一步打了勾，还停在这一步，没有“下一个任务”。任务 3、4、5 都没有“B 也跑一次”（第七轮走查第 25 条）。
  fireEvent.click(screen.getByRole('tab', { name: /^会话/ })); const ran = (text: string) => [...document.querySelectorAll<HTMLElement>('.guide-steps > li')].find(item => item.textContent!.includes(text))!.dataset.state;
  for (const [name, text] of [['A', '再在 A 上跑一次练习卷']] as const) {
    fireEvent.click(within(screen.getByRole('navigation', { name: '会话名单' })).getByRole('button', { name: new RegExp(`^${name}`) })); const start = () => screen.getAllByRole('button', { name: '开始运行' }).at(-1) as HTMLButtonElement;
    // 测试里的回放一眨眼就完，“自动排队”有时来不及发，那次就不算：再跑一次。
    for (let tries = 0; tries < 8 && ran(text) !== 'done'; tries++) { await press('示例文字：当前任务'); await waitFor(() => expect(start().disabled).toBe(false), { timeout: 20_000 }); fireEvent.click(start()); await waitFor(() => expect(document.querySelector('.session-status')!.textContent).toContain('正在运行')); await waitFor(() => expect(document.querySelector('.session-status')!.textContent).not.toContain('正在运行'), { timeout: 30_000 }); await waitFor(() => expect(ran(text)).toBe('done'), { timeout: 3000 }).catch(() => {}); }
    expect(ran(text)).toBe('done');
  }
  expect(announce()).toContain(COLLECT); expect(hint()).toBe('周老师的办好了，只差这一步，收好才能进下一个任务。存下、看补充、看排队的，都是她说完以后的事。它叫“答复处理”。'); expect(screen.queryByRole('button', { name: '下一个任务：交付小测' })).toBeNull();
  await wiring(); await idle(); collect(...four); await step('这个任务做完了');
  // 交付前，B 才再做一趟：练习卷、自测卷都用现在的接法。
  await press('下一个任务：交付小测'); await waitFor(() => expect(announce()).not.toContain('这个任务做完了'), { timeout: 20_000 }); expect(announce()).toContain('在 B 上做糖糖的两份：练习卷，再排一次自测卷'); await through('选择作品并评测'); await press('帮我做这一步');
  fireEvent.click(await within(await screen.findByRole('dialog', { name: '选择作品并评测' }, { timeout: 20_000 })).findByRole('button', { name: '开始评测' })); await waitFor(() => expect(announce()).not.toContain('选择作品并评测'), { timeout: 20_000 }); await through();
  fireEvent.click(await within(await screen.findByRole('dialog', { name: '这一关通关了' })).findByRole('button', { name: '进入第六关' })); fireEvent.click(within(await screen.findByRole('dialog', { name: /暴雨夜/ }, { timeout: 30_000 })).getByRole('button', { name: '跳过' }));
  await waitFor(() => expect(announce()).toContain('任务 1 ·'), { timeout: 20_000 }); await wiring(); for (const [kind, size] of [['context', 5], ['tools', 5], ['answer', 4]] as const) expect(card(`module-${kind}`).textContent, kind).toContain(`${size} 样`);
}, 300_000);
