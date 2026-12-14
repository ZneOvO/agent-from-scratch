import { cp, mkdir, readdir, readFile, realpath, stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join, relative, sep } from 'node:path';

// Type declarations and source maps are never loaded by the packaged server.
const RUNTIME_UNUSED = /\.(?:d\.[cm]?ts|map)$/;
const LICENSE_FILE = /^(?:licen[cs]e|copying|notice)(?:[.-].*)?$/i;

/** Resolves the installed production dependency graph below `rootNames` (declared root dependencies). */
export async function resolveProductionGraph(projectRoot, rootNames) {
  const nodes = new Map();
  async function resolvePackage(name, parent) {
    const require = createRequire(join(parent, 'package.json'));
    // A dependency may share a name with a Node builtin (for example punycode).
    for (const directory of require.resolve.paths(`${name}/package.json`) ?? []) {
      const candidate = join(directory, name);
      try {
        if ((await stat(join(candidate, 'package.json'))).isFile()) return await realpath(candidate);
      } catch (error) { if (error.code !== 'ENOENT' && error.code !== 'ENOTDIR') throw error; }
    }
    return undefined;
  }
  async function visit(source) {
    if (nodes.has(source)) return nodes.get(source);
    const manifest = JSON.parse(await readFile(join(source, 'package.json'), 'utf8'));
    const node = { source, name: manifest.name, version: manifest.version, license: manifest.license ?? 'See package files', dependencies: new Map() };
    nodes.set(source, node);
    const dependencies = { ...manifest.peerDependencies, ...manifest.dependencies, ...manifest.optionalDependencies };
    for (const name of Object.keys(dependencies)) {
      const target = await resolvePackage(name, source);
      const optional = name in (manifest.optionalDependencies ?? {}) || manifest.peerDependenciesMeta?.[name]?.optional;
      if (!target) {
        if (optional) continue;
        throw new Error(`Missing production dependency ${name} required by ${manifest.name}. Run a frozen-lockfile install first.`);
      }
      node.dependencies.set(name, await visit(target));
    }
    return node;
  }
  const rootManifest = JSON.parse(await readFile(join(projectRoot, 'package.json'), 'utf8'));
  const roots = new Map();
  for (const name of rootNames) {
    if (!(name in rootManifest.dependencies)) throw new Error(`Runtime package ${name} must be a declared production dependency.`);
    const source = await resolvePackage(name, projectRoot);
    if (!source) throw new Error(`Missing production dependency ${name}.`);
    roots.set(name, await visit(source));
  }
  return { roots, nodes };
}

const summary = nodes => [...nodes.values()].map(({ name, version, license }) => ({ name, version, license }));

// Reconstruct an ordinary npm directory tree from the installed production graph.
// This deliberately copies real files: pnpm junctions do not survive a portable ZIP.
// `rootNames` are the packages the bundled server loads at runtime (dist/server/runtime-packages.json);
// everything else is already inside the server bundle or the Vite web build.
export async function copyProductionDependencies(projectRoot, destination, rootNames) {
  const { roots, nodes } = await resolveProductionGraph(projectRoot, rootNames);
  // Reserve direct dependencies before hoisting transitive packages.
  const hoisted = new Map(roots);
  for (const node of nodes.values()) if (!hoisted.has(node.name)) hoisted.set(node.name, node);
  let copies = 0;
  async function install(node, target, ancestors) {
    await mkdir(target, { recursive: true });
    await cp(node.source, target, {
      recursive: true, dereference: true,
      filter: source => !relative(node.source, source).split(sep).some(part => part === 'node_modules' || part === '.git') && !RUNTIME_UNUSED.test(source),
    });
    copies++;
    // Conflicting versions are nested only at the dependency that needs them.
    const visible = new Map(ancestors);
    const nested = [...node.dependencies].filter(([name, dependency]) => visible.get(name)?.source !== dependency.source);
    for (const [name, dependency] of nested) visible.set(name, dependency);
    for (const [name, dependency] of nested) await install(dependency, join(target, 'node_modules', name), visible);
  }
  for (const [name, node] of hoisted) await install(node, join(destination, name), hoisted);
  return { copies, packages: summary(nodes) };
}

/**
 * Collects license texts for every production package, including those compiled into the
 * server bundle or the web build (they no longer ship as package directories).
 */
export async function collectProductionLicenses(projectRoot) {
  const rootManifest = JSON.parse(await readFile(join(projectRoot, 'package.json'), 'utf8'));
  const { nodes } = await resolveProductionGraph(projectRoot, Object.keys(rootManifest.dependencies));
  const sections = [];
  for (const node of [...nodes.values()].sort((a, b) => `${a.name}@${a.version}`.localeCompare(`${b.name}@${b.version}`))) {
    const files = (await readdir(node.source, { withFileTypes: true })).filter(entry => entry.isFile() && LICENSE_FILE.test(entry.name)).map(entry => entry.name).sort();
    const texts = [];
    for (const file of files) texts.push((await readFile(join(node.source, file), 'utf8')).trim());
    sections.push(`${'='.repeat(78)}\n${node.name}@${node.version} (${node.license})\n${'='.repeat(78)}\n${texts.length ? texts.join('\n\n') : `License: ${node.license}. The package ships no separate license file.`}\n`);
  }
  return { packages: summary(nodes), text: sections.join('\n') };
}
