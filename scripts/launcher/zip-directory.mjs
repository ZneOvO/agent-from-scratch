import { readFile, readdir, writeFile, rename, stat } from 'node:fs/promises';
import { basename, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash, randomUUID } from 'node:crypto';
import { zipSync } from 'fflate';

/** Standard UTF-8 ZIP without system archiver / locale / junction dependencies. */
export async function zipDirectory(source, archive) {
  const root = resolve(source);
  const destination = resolve(archive);
  try { await stat(destination); throw new Error(`Archive already exists: ${destination}`); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  const entries = await readdir(root, { recursive: true, withFileTypes: true });
  if (entries.some(entry => entry.isSymbolicLink())) throw new Error('Portable archives must contain real files, not links.');
  const files = entries.filter(entry => entry.isFile());
  if (files.length > 65000) throw new Error('Package exceeds the supported ZIP entry count.');
  const contents = Object.create(null);
  let bytes = 0;
  const manifest = [];
  for (let offset = 0; offset < files.length; offset += 24) {
    await Promise.all(files.slice(offset, offset + 24).map(async entry => {
      const absolute = join(entry.parentPath, entry.name);
      const content = await readFile(absolute);
      bytes += content.byteLength;
      manifest.push({ path: relative(root, absolute).split(sep).join('/'), bytes: content.byteLength, sha256: createHash('sha256').update(content).digest('hex') });
      if (bytes > 1024 * 1024 * 1024) throw new Error('Package exceeds the supported 1 GiB uncompressed size.');
      contents[`${basename(root)}/${relative(root, absolute).split(sep).join('/')}`] = content;
    }));
  }
  const ordered = Object.fromEntries(Object.keys(contents).sort().map(name => [name, contents[name]]));
  // Level 6 saves ~2 MB on node.exe over level 1; higher levels gain nothing measurable.
  const compressed = zipSync(ordered, { level: 6 });
  const pending = `${destination}.partial-${randomUUID()}`;
  await writeFile(pending, compressed, { flag: 'wx' });
  await rename(pending, destination);
  const sha256 = createHash('sha256').update(compressed).digest('hex');
  await writeFile(`${destination}.sha256`, `${sha256}  ${basename(destination)}\n`);
  await writeFile(`${destination}.manifest.json`, JSON.stringify(manifest.sort((a, b) => a.path.localeCompare(b.path)), null, 2));
  return { archive: destination, files: files.length, bytes: compressed.byteLength, sha256 };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (!process.argv[2] || !process.argv[3]) throw new Error('Usage: node scripts/launcher/zip-directory.mjs <release-directory> <new-archive.zip>');
  console.log(JSON.stringify(await zipDirectory(process.argv[2], process.argv[3]), null, 2));
}
