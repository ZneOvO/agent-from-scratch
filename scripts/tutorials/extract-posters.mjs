import { readFile, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
const evidence = process.env.TUTORIAL_EVIDENCE_DIR;
if (!evidence) throw Error('Set TUTORIAL_EVIDENCE_DIR to the current evidence directory.');
const recordings = JSON.parse(await readFile('scripts/tutorials/recordings.json', 'utf8')).recordings;
const ids = process.argv[2]?.split(',') ?? recordings.map(r => r.id), results = [];
for (const id of ids) {
  const row = recordings.find(r => r.id === id);
  if (row?.status !== 'verified' || !row.reviewEvidence || !/^\/tutorials\/video\/v3\/[\w-]+-poster\.png$/.test(row.poster)) throw Error('Only reviewed current v3 posters may be regenerated: ' + id);
  const review = JSON.parse(await readFile(row.reviewEvidence, 'utf8'));
  const video = 'apps/web/public' + row.src, file = 'apps/web/public' + row.poster;
  if (createHash('sha256').update(await readFile(video)).digest('hex') !== review.sha256) throw Error('Review is for another encoded video: ' + id);
  const phase = review.phases.find(p => p.name === row.posterPhase);
  if (!phase) throw Error('Missing reviewed poster phase: ' + id);
  const time = phase.seconds;
  const r = spawnSync(process.env.FFMPEG_PATH ?? 'C:/Users/23985/AppData/Local/ms-playwright/ffmpeg-1011/ffmpeg-win64.exe', ['-hide_banner', '-loglevel', 'error', '-y', '-ss', String(time), '-i', video, '-frames:v', '1', file], { encoding: 'utf8' });
  if (r.status !== 0) throw Error(r.stderr);
  results.push({ id, time, file, exit: r.status, sha256: createHash('sha256').update(await readFile(file)).digest('hex') });
}
await writeFile(`${evidence}/poster-extraction.json`, JSON.stringify(results, null, 2) + '\n');
console.log(JSON.stringify(results));
