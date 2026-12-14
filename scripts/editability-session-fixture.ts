// Test-only reproducible Canvas → Session import, with a fresh private fixture store.
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fixtureCanvasService } from '../tests/fixtures/canvas';
import { importBuildLoopExecution, sessionRoundReference } from '../packages/levels/src';
const output = process.env.N02_OUTPUT;
if (!output) throw Error('N02_OUTPUT required');
await mkdir(output, { recursive: true });
const host = await fixtureCanvasService({ directory: join(output, 'store') });
try {
  const request = host.request('build-loop', { kind: 'case', taskSetVersion: '2.0.0', caseId: 'loop-three-pages' });
  const compiled = await host.service.compile(host.sessionId, request);
  if (!compiled.ok) throw Error(JSON.stringify(compiled.diagnostics));
  const solution = sessionRoundReference(importBuildLoopExecution(compiled.solution), 5);
  await writeFile('apps/web/src/editor/session/harness/editability-imported.json', JSON.stringify(solution, null, 2));
  await writeFile(join(output, 'source.json'), JSON.stringify({ request, compiled, solution, sourceCommit: 'd5c6055e7f8c8837a00fb965027cfcba3ead528e', path: 'CanvasService.compile → importBuildLoopExecution → sessionRoundReference(5)', counts: host.counts(), external: { model: 0, webpage: 0 } }, null, 2));
  console.log(JSON.stringify({ nodes: solution.agents[0]!.flow.nodes.length, counts: host.counts() }));
} finally { await host.close(); }
