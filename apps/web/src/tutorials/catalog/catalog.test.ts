import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TEACHING_COMPONENTS } from '../../../../../packages/capabilities/src';
import { sessionRegistrations } from '../../../../../packages/capabilities/src/session';
import { productionTutorials, tutorialRegistry } from './index';

const map = JSON.parse(readFileSync('docs/work-products/canvas-teaching-content-refinement/n04/page-media-map.json', 'utf8')) as { pages: { pageId: string; component: string | null; ports: string[] }[] };
describe('current tutorial coverage and truthful local media', () => {
 it('provides 26 component/task/idea introductions and preserves all diagnostic topics', () => {
  expect([...tutorialRegistry.keys()]).toEqual(['connect-model','compose-messages','call-tools','build-loop','session-control']);
  expect(productionTutorials.map(t => t.intro.length)).toEqual([5,5,4,5,7]);
  expect(productionTutorials.map(t => t.introRevision)).toEqual([2,2,2,2,2]);
  expect(productionTutorials.map(t => t.topics.map(x => x.id))).toEqual([
   ['get-api-key','model-connection','canvas-connect','run-read-evaluate'],
   ['roles-and-assembly','append-real-history','system-json','same-method-new-input'],
   ['tool-description','tool-wiring','tool-results','tool-new-page'],
   ['data-and-control','append-tool-messages','branch-and-memory','finish-and-stop','loop-two-three-pages'],
   ['session-ab','session-save-load','session-supplements','session-next-task','session-stop-recover-deliver'],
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
 it('draws only real current component ports and includes every Session primitive port', () => {
  for(const page of map.pages.filter(p => p.component)) {
   const component=TEACHING_COMPONENTS.find(c => c.kind === page.component);
   const session=sessionRegistrations().find(r => r.definition.id === page.component)?.definition;
   const actual=component?component.ports.map(p => `${p.direction==='input'?'<':'>'}${p.name}:${p.type}`):session?[
    '<enter:control',...session.inputs.map(p => `<${p.name}:${p.dataType}`),...session.outputs.map(p => `>${p.name}:${p.dataType}`),...session.exits.map(p => `>${p}:control`),
   ]:[];
   expect(actual.length,page.component!).toBeGreaterThan(0);
   for(const port of page.ports) expect(actual,page.pageId).toContain(port);
   if(session) expect([...page.ports].sort()).toEqual(actual.sort());
  }
  expect(map.pages.some(p=>p.component==='session.control')).toBe(false);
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
