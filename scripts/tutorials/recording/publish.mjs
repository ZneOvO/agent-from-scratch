// Publishes a reviewed take: copies each clip and poster into the product's media directory, keeps the
// small evidence files beside the other tutorial evidence, and points recordings.json at them.
// Run generate-diagrams, verify-playback and make-manifest afterwards (see ../README.md).
//
//   node scripts/tutorials/recording/publish.mjs <take directory>
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

// A new directory per take, so a desktop WebView that cached the previous clips cannot show them again.
const take = process.argv[2], version = 'v6', evidence = process.env.TUTORIAL_EVIDENCE_DIR;
if (!take || !evidence) throw Error('Usage: TUTORIAL_EVIDENCE_DIR=… node scripts/tutorials/recording/publish.mjs <take directory>');
const registryPath = 'scripts/tutorials/recordings.json', registry = JSON.parse(await readFile(registryPath, 'utf8'));
const media = `apps/web/public/tutorials/video/${version}`, kept = join(evidence, 'recording');
await mkdir(media, { recursive: true }); await mkdir(kept, { recursive: true });
const sha = async file => createHash('sha256').update(await readFile(file)).digest('hex');
for (const entry of registry.recordings) {
  const dir = join(take, entry.id), recording = JSON.parse(await readFile(join(dir, 'recording.json'), 'utf8')), capture = JSON.parse(await readFile(join(dir, 'capture.json'), 'utf8'));
  if (recording.errors.length || recording.external.length || recording.real.model || recording.real.webpage) throw Error('Clip is not clean: ' + entry.id);
  await cp(join(dir, entry.id + '.webm'), join(media, entry.id + '.webm')); await cp(join(dir, entry.id + '-poster.png'), join(media, entry.id + '-poster.png'));
  // The capture lists every frame file of the take; keep what describes the clip, not the frame paths.
  const summary = { id: entry.id, sourceCommit: recording.sourceCommit, encodedSize: capture.encodedSize, rawSize: capture.rawSize, duration: recording.encoded.duration, frameRate: recording.encoded.frameRate, capturedFrames: capture.frames.length, posterPhase: recording.posterPhase, phases: recording.phases, regions: capture.regions.map(({ label, selectors, camera, atFrame }) => ({ label, selectors, camera, atFrame })), surface: capture.surface, annotation: capture.annotation, serviceCounts: recording.counts, modelRequests: recording.requests.length, bridgeCalls: recording.bridgeCalls.length, pageErrors: recording.errors, externalRequests: recording.external, real: recording.real, sha256: { video: await sha(join(media, entry.id + '.webm')), poster: await sha(join(media, entry.id + '-poster.png')) } };
  await writeFile(join(kept, entry.id + '.json'), JSON.stringify(summary, null, 2) + '\n');
  Object.assign(entry, { status: 'verified', reason: '学习体验改版后按新界面重录：真实渲染器、隔离服务、无效示例数据。', src: `/tutorials/video/${version}/${entry.id}.webm`, poster: `/tutorials/video/${version}/${entry.id}-poster.png`, sourceCommit: recording.sourceCommit, playbackEvidence: `${evidence}/playback-evidence.json`, recordingEvidence: `${evidence}/recording/${entry.id}.json`, posterPhase: recording.posterPhase, recordingScript: 'scripts/tutorials/recording/record.mjs', fixtureScript: 'scripts/tutorials/recording/server.ts' });
  for (const stale of ['reviewEvidence', 'cameraEvidence', 'reviewDirectory']) delete entry[stale];
}
registry.owner = 'learner-experience';
await writeFile(registryPath, JSON.stringify(registry, null, 2) + '\n');
console.log(JSON.stringify({ published: registry.recordings.map(r => r.id), media, evidence: kept }));
