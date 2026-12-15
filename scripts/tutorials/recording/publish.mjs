// 发布一次审过的录制：把成片和海报复制到产品的素材目录，把每段的小结存进证据目录，更新 recordings.json。
// 只处理这次录了的片段，别的片段不动。之后依次运行 generate-diagrams、verify-playback、make-manifest（见 ../README.md）。
//
//   node scripts/tutorials/recording/publish.mjs <录制输出目录>
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { evidenceDirectory as evidence } from '../evidence.mjs';

// 每次发布换一个目录，浏览器缓存里的旧录像就不会被当成新的。
const take = process.argv[2], version = 'v7';
if (!take) throw Error('用法：node scripts/tutorials/recording/publish.mjs <录制输出目录>');
const sha = async file => createHash('sha256').update(await readFile(file)).digest('hex');
const registryPath = 'scripts/tutorials/recordings.json', registry = JSON.parse(await readFile(registryPath, 'utf8'));
const media = `apps/web/public/tutorials/video/${version}`, kept = join(evidence, 'recording');
await mkdir(media, { recursive: true }); await mkdir(kept, { recursive: true });
const taken = registry.recordings.filter(entry => existsSync(join(take, entry.id, 'recording.json')));
if (!taken.length) throw Error('这个目录里没有录好的片段：' + take);
for (const entry of taken) {
  const dir = join(take, entry.id), recording = JSON.parse(await readFile(join(dir, 'recording.json'), 'utf8')), capture = JSON.parse(await readFile(join(dir, 'capture.json'), 'utf8'));
  if (recording.errors.length || recording.external.length) throw Error('Clip is not clean: ' + entry.id);
  await cp(join(dir, entry.id + '.webm'), join(media, entry.id + '.webm')); await cp(join(dir, entry.id + '-poster.png'), join(media, entry.id + '-poster.png'));
  // The capture lists every frame file of the take; keep what describes the clip, not the frame paths.
  const summary = { id: entry.id, sourceCommit: recording.sourceCommit, encodedSize: capture.encodedSize, rawSize: capture.rawSize, duration: recording.encoded.duration, frameRate: recording.encoded.frameRate, capturedFrames: capture.frames.length, posterPhase: recording.posterPhase, phases: recording.phases, regions: capture.regions.map(({ label, selectors, camera, atFrame }) => ({ label, selectors, camera, atFrame })), surface: capture.surface, annotation: capture.annotation, modelRequests: recording.requests.length, pageErrors: recording.errors, externalRequests: recording.external, sha256: { video: await sha(join(media, entry.id + '.webm')), poster: await sha(join(media, entry.id + '-poster.png')) } };
  await writeFile(join(kept, entry.id + '.json'), JSON.stringify(summary, null, 2) + '\n');
  Object.assign(entry, { status: 'verified', reason: '纯网页版按新界面重录：真实页面和本地后端，模型回复来自演示脚本，示例 key 无效。', src: `/tutorials/video/${version}/${entry.id}.webm`, poster: `/tutorials/video/${version}/${entry.id}-poster.png`, sourceCommit: recording.sourceCommit, playbackEvidence: `${evidence}/playback-evidence.json`, recordingEvidence: `${evidence}/recording/${entry.id}.json`, posterPhase: recording.posterPhase, recordingScript: 'scripts/tutorials/recording/record.mjs', fixtureScript: 'scripts/tutorials/recording/server.ts' });
  for (const stale of ['reviewEvidence', 'cameraEvidence', 'reviewDirectory']) delete entry[stale];
}
registry.owner = 'learner-experience';
await writeFile(registryPath, JSON.stringify(registry, null, 2) + '\n');
console.log(JSON.stringify({ published: taken.map(r => r.id), media, evidence: kept }));
