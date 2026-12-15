// 构建后核对：dist/web 里的教学素材和素材清单，跟源文件逐字节一致。先运行 corepack pnpm build。
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const sha = bytes => createHash('sha256').update(bytes).digest('hex'), list = '/tutorials/media-manifest.json';
const source = path => readFile('apps/web/public' + path), built = path => readFile('dist/web' + path);
const manifest = JSON.parse(await source(list));
for (const asset of manifest.assets) if (sha(await source(asset.path)) !== asset.sha256 || sha(await built(asset.path)) !== asset.sha256) throw Error('素材和清单对不上：' + asset.path);
if (!(await source(list)).equals(await built(list))) throw Error('dist 里的素材清单和源文件不一致');
console.log(JSON.stringify({ files: manifest.assets.length, totalMediaBytes: manifest.totalMediaBytes }));
