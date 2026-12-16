import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TEACHING_COMPONENTS } from '../../../../../packages/capabilities/src';
import { contextRegistrations } from '../../../../../packages/capabilities/src/context';
import { sessionRegistrations } from '../../../../../packages/capabilities/src/session';
import { productionTutorials, tutorialRegistry } from './index';

import { pathToFileURL } from 'node:url';

// 每页画了哪个组件、哪些端口，直接取自图解的内容源（scripts/tutorials/）。
// 原来读的是生成图解时顺带写出的 page-media-map.json；那份文件不在仓库里，
// 2026-12-14 项目负责人决定不取回。它的这两列本来就是从内容源原样抄出来的。
type SourceWiring = { nodes: { id: string; kind: string; ports: string[] }[]; wires: { from: string; to: string }[] };
type SourceSlide = { id: string; title: string; body: string[]; component?: string; ports?: string[]; wiring?: SourceWiring };
type SourceLevel = { levelId: string; intro: SourceSlide[]; topics: { id: string; slides: SourceSlide[] }[] };
const source = await import(pathToFileURL(resolve('scripts/tutorials/content-data.mjs')).href) as { levels: SourceLevel[] };
const sourceSlides = source.levels.flatMap(level => [...level.intro, ...level.topics.flatMap(topic => topic.slides)]);
const map = { pages: sourceSlides.map(slide => ({ pageId: slide.id, component: slide.component ?? null, ports: slide.ports ?? [] })) };
const registrations = [...sessionRegistrations(), ...contextRegistrations()];
/** 一个组件真实有的端口，写法和内容源一样：“<名字:类型”是输入，“>名字:类型”是输出。 */
function realPorts(kind: string): string[] {
 const component=TEACHING_COMPONENTS.find(c => c.kind === kind);
 if(component) return component.ports.map(p => `${p.direction==='input'?'<':'>'}${p.name}:${p.type}`);
 const definition=registrations.find(r => r.definition.id === kind)?.definition;
 return definition?['<enter:control',...definition.inputs.map(p => `<${p.name}:${p.dataType}`),...definition.outputs.map(p => `>${p.name}:${p.dataType}`),...definition.exits.map(p => `>${p}:control`)]:[];
}
describe('current tutorial coverage and truthful local media', () => {
 it('provides 36 component/task/idea introductions and preserves all diagnostic topics', () => {
  expect([...tutorialRegistry.keys()]).toEqual(['connect-model','compose-messages','call-tools','build-loop','session-control','context-management']);
  expect(productionTutorials.map(t => t.intro.length)).toEqual([6,6,4,5,7,8]);
  expect(productionTutorials.map(t => t.introRevision)).toEqual([4,4,3,3,3,1]);
  expect(productionTutorials.map(t => t.topics.map(x => x.id))).toEqual([
   ['get-api-key','model-connection','canvas-connect','run-read-evaluate','token-usage'],
   ['roles-and-assembly','append-real-history','system-json','same-method-new-input','context-view'],
   ['tool-description','tool-wiring','tool-results','tool-new-page','context-view'],
   ['data-and-control','append-tool-messages','branch-and-memory','finish-and-stop','loop-two-three-pages','context-view'],
   ['session-ab','session-save-load','session-supplements','session-next-task','session-stop-recover-deliver','context-view'],
   ['context-parts','context-compact','context-tradeoff','context-auto','context-notice'],
  ]);
  const slides=productionTutorials.flatMap(t => [...t.intro,...t.topics.flatMap(topic => topic.slides)]);
  expect(new Set(slides.map(s => s.id)).size).toBe(slides.length);
  for(const t of productionTutorials) {
   // Every level leads with why and ends with the task.
   expect(t.intro[0]!.id).toMatch(/intro-idea$/);expect(t.intro.at(-1)!.id).toMatch(/intro-task$/);
   for(const topic of t.topics) expect(topic.slides.some(s => s.media.kind !== 'illustration')).toBe(true);
  }
  expect(JSON.stringify(slides)).not.toMatch(/连接与共同设置|应用连接配置|绑定当前会话|撤销并忘记|messages\.resume/);
  // Learners never see internal component ids or the duplicated text-steps fold in captions.
  expect(JSON.stringify(slides)).not.toMatch(/的真实端口与数据示例|隔离示例/);
 });
 it('ships exactly the pages of the content source, with the same titles and text', () => {
  const shipped=productionTutorials.flatMap(t => [...t.intro,...t.topics.flatMap(topic => topic.slides)]);
  expect(shipped.map(s => s.id)).toEqual(sourceSlides.map(s => s.id));
  expect(shipped.map(s => [s.title,s.body])).toEqual(sourceSlides.map(s => [s.title,s.body]));
  expect(map.pages.filter(p => p.component).length).toBeGreaterThan(0);
 });
 it('draws only real current component ports and includes every Session primitive port', () => {
  for(const page of map.pages.filter(p => p.component)) {
   const actual=realPorts(page.component!);
   expect(actual.length,page.component!).toBeGreaterThan(0);
   for(const port of page.ports) expect(actual,page.pageId).toContain(port);
   if(page.component!.startsWith('session.')) expect([...page.ports].sort()).toEqual(actual.sort());
  }
  expect(map.pages.some(p=>p.component==='session.control')).toBe(false);
 });
 it('joins only real ports in the wiring diagrams', () => {
  const wirings=sourceSlides.flatMap(slide => slide.wiring?[slide.wiring]:[]);
  expect(wirings.map(w => w.wires.length)).toEqual([6,2,4]);
  for(const { nodes, wires } of wirings) {
   for(const node of nodes) for(const port of node.ports) expect(realPorts(node.kind),node.kind).toContain(port);
   const typeOf=(end: string, sign: string)=>{const [id,port]=end.split('.');return nodes.find(n => n.id === id)?.ports.find(p => p.startsWith(`${sign}${port}:`))?.split(':')[1];};
   for(const { from, to } of wires) {
    const source=typeOf(from,'>'),target=typeOf(to,'<');
    expect(source,`${from} → ${to}`).toBeDefined();expect(target,`${from} → ${to}`).toBeDefined();
    expect(source==='control',`${from} → ${to}`).toBe(target==='control');
   }
  }
 });
 it('ships every referenced local asset, with no autonomous or network-backed SVG', () => {
  const assets=new Set<string>();
  for(const t of productionTutorials) for(const s of [...t.intro,...t.topics.flatMap(topic=>topic.slides)]) {
   expect(s.media.fallbackSteps.length).toBeGreaterThanOrEqual(3);
   const m=s.media;if(m.kind==='illustration')assets.add(m.src);else{assets.add(m.poster);if(m.kind==='video')assets.add(m.src);else m.frames.forEach(f=>assets.add(f.src));}
  }
  for(const asset of assets) {
   expect(asset.startsWith('/tutorials/')).toBe(true);expect(asset).not.toMatch(/harness|fixture|\.\./);
   const file=resolve('apps/web/public'+asset);expect(existsSync(file),asset).toBe(true);
   const bytes=readFileSync(file);expect(bytes.length).toBeGreaterThan(100);
   if(asset.endsWith('.svg'))expect(bytes.toString()).not.toMatch(/<(?:animate|set|script)\b|(?:href|src)=["'](?:https?:|data:)/i);
  }
 });
});
