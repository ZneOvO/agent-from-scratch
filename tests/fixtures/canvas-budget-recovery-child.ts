import { writeFile, access } from 'node:fs/promises';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { createPersistentRealCallBudget } from '../../apps/server/src/real-call-budget';
const [path, directory, label, rejectionMode = 'exit-immediately'] = process.argv.slice(2);
if (!path || !directory || !label) throw Error('Fixture paths required');
if (!['exit-immediately', 'exit-before-parent-event'].includes(rejectionMode)) throw Error('Unknown rejection mode');
async function waitForFile(name: string) {
  for (let i = 0; ; i++) { try { await access(join(directory!, name)); return; } catch { if (i > 1000) throw Error(`Fixture barrier timeout: ${name}`); await new Promise(resolve => setTimeout(resolve, 10)); } }
}
async function reply(result: object) {
  await new Promise<void>((resolve, reject) => process.stdout.write(`${JSON.stringify(result)}\n`, error => error ? reject(error) : resolve()));
}
let budget: Awaited<ReturnType<typeof createPersistentRealCallBudget>>;
try {
  budget = await createPersistentRealCallBudget(path, { async afterContendedGuardRead() {
    await writeFile(join(directory, `observed-${label}`), 'old dead owner read');
    await waitForFile('recover-go');
  } });
} catch (error) {
  await reply({ opened: false, code: error && typeof error === 'object' ? Reflect.get(error, 'code') : 'unknown' });
  if (rejectionMode === 'exit-before-parent-event') await waitForFile('rejected-exit-go');
  process.exit(0);
}
const input = createInterface({ input: process.stdin });
const released = new Promise<void>((resolve, reject) => {
  input.once('line', line => line === 'release' ? resolve() : reject(Error('Unexpected fixture command')));
  input.once('close', () => reject(Error('Fixture input closed before release')));
  input.once('error', reject);
});
try { await Promise.all([reply({ opened: true, pid: process.pid, usage: budget.usage() }), released]); }
finally { input.close(); await budget.close(); }
process.exit(0);
