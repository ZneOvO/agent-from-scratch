import { fixtureCanvasService } from './canvas';
import type { StorageBoundary } from '../../apps/server/src/canvas/storage';

const [directory, boundary, operation, runId] = process.argv.slice(2);
if (!directory || !boundary) throw Error('Isolated fixture directory and boundary required');
const h = await fixtureCanvasService({ directory, store: { boundary(point: StorageBoundary) { if (point === boundary) process.exit(77); } } });
if (operation === 'evaluate') {
  if (!runId) throw Error('Run required');
  await h.evaluate(runId);
} else {
  const request = h.request('connect-model', { kind: 'teaching', round: 1, currentInput: 'crash fixture question', history: [] });
  request.requestId = 'crash-start-request'; await h.run(request);
}
await h.close();
throw Error('Requested crash boundary was not reached');
