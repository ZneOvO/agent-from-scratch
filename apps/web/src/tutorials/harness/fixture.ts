import { defineTutorial } from '../schema';
import type { TutorialMedia, TutorialSlide } from '../schema';
const asset = '/src/tutorials/harness/assets/';
const source = 'n02 自制播放器生命周期 fixture；不是正式课程操作实录';
const messageSteps = ['本轮消息携带用户输入，沿数据线送入模型。', '模型收到本轮消息后产生回复；图中演示不发送真实请求。', '回复沿输出连线进入结果屏幕。每次输入与输出都有明确来源。'];
export const fixtureVideo: TutorialMedia = { kind: 'video', src: `${asset}message-flow.webm`, poster: `${asset}message-2.svg`, mimeType: 'video/webm', alt: '演示图解：消息进入模型，回复沿连线到达结果屏幕', fallbackSteps: messageSteps, source };
function motion(prefix: string, captions: string[], steps: string[]): TutorialMedia {
  return { kind: 'motion', poster: `${asset}${prefix}-2.svg`, alt: captions.at(-1)!, source, fallbackSteps: steps, frames: captions.map((caption, index) => ({ src: `${asset}${prefix}-${index}.svg`, alt: caption, caption, durationMs: 1400 })) };
}
const message = motion('message', ['① 输入沿线送入模型', '② 模型产生一次回复', '③ 回复到达结果屏幕'], messageSteps);
const tool = motion('tool', ['① 声明可用工具与参数', '② 模型提出带名称的请求', '③ 执行后返回对应结果'], ['声明只描述工具用途，并未执行。', '模型提出包含名称、参数与请求身份的工具请求。', '程序执行该请求，把结果与原请求身份对应。']);
const session = motion('session', ['① 会话 A 保存自己的历史', '② 会话 B 使用独立历史', '③ 两个会话保留各自结果'], ['会话 A 和 B 各有独立输入与历史。', '切换可见会话，不等于停止另一个会话的 Run。', '完成的结果归属原会话，不能互相覆盖。']);
const slide = (id: string, title: string, media: TutorialMedia, body: string): TutorialSlide => ({ id, title, media, body: [body] });
export const fixtureTutorial = defineTutorial({
  levelId: 'fixture-first-call', title: '第一关 · 播放器验收样例', contentVersion: '1.0.0', introRevision: 1,
  intro: [
    slide('intro-components', '消息、模型与结果', { kind: 'illustration', src: `${asset}message-2.svg`, alt: '三个组件通过数据连线构成一次输入与输出', source, fallbackSteps: messageSteps }, '本轮消息进入模型，回复通过连线到达结果屏幕。先认识三个角色，再看它们如何协作。'),
    slide('intro-task', '看一次数据如何流动', fixtureVideo, '演示自动开始，无需点击播放。输入、调用、输出是连续的三个步骤；本样例只播放本地视频。'),
    slide('intro-idea', '连接让来源清楚可见', message, '连线明确了每一份内容从哪里来、送到哪里。读完三页后点击“开始搭建”，才记录本次入门完成。'),
  ],
  topics: [
    { id: 'messages', title: '消息与回复', slides: [slide('messages-flow', '跟随一次消息', fixtureVideo, '查看消息沿连线前进，输出只来自当前调用。'), slide('messages-source', '分清输入与结果', message, '沿箭头回看来源；不要把模型回复当作本轮用户输入。')] },
    { id: 'tools', title: '请求与执行', slides: [slide('tools-request', '提出请求不等于执行', tool, '工具声明、模型请求与程序执行是三个阶段。'), slide('tools-result', '结果对应原请求', { kind: 'illustration', src: `${asset}tool-2.svg`, alt: '结果卡保留工具请求的对应关系', source, fallbackSteps: tool.fallbackSteps }, '只有程序完成执行后才有结果；结果应对应请求的身份。')] },
    { id: 'sessions', title: 'A/B 会话分离', slides: [slide('sessions-isolation', '两个独立容器', session, 'A 和 B 分别保留自己的历史与结果。切换查看不会把它们合成一个会话。'), slide('sessions-ownership', '结果回到原会话', { kind: 'illustration', src: `${asset}session-2.svg`, alt: 'A 与 B 两个容器各有独立历史和完成结果', source, fallbackSteps: session.fallbackSteps }, '确认结果属于哪个会话，再继续对应任务。')] },
  ],
});
