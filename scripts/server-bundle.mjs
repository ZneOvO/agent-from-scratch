import { isBuiltin } from 'node:module';
import { build } from 'esbuild';

/**
 * Packages the server still loads from app/node_modules at runtime. Every other
 * dependency is bundled into the single server file, so the portable package does
 * not read thousands of small module files (slow on a cold disk / first antivirus scan).
 * jsdom stays external: it resolves worker files and optional peers at runtime, and
 * the server only loads it lazily on the first webpage read.
 */
export const SERVER_RUNTIME_PACKAGES = Object.freeze(['jsdom']);

// Bundled CommonJS dependencies (fastify, undici…) call require() for Node builtins.
const requireBanner = "import { createRequire as __agentLearningCreateRequire } from 'node:module'; const require = __agentLearningCreateRequire(import.meta.url);";

const packageName = specifier => specifier.startsWith('@') ? specifier.split('/').slice(0, 2).join('/') : specifier.split('/')[0];

/** Bundles a Node server entry (production server or a native test fixture) with the shipped runtime layout. */
export async function bundleServer(options) {
  const result = await build({
    bundle: true, platform: 'node', format: 'esm', target: 'node24',
    external: [...SERVER_RUNTIME_PACKAGES], banner: { js: requireBanner },
    ...options, metafile: true,
  });
  const unexpected = new Set();
  for (const input of Object.values(result.metafile.inputs))
    for (const item of input.imports)
      // "<runtime>" is esbuild's own helper module, not a package.
      if (item.external && item.path !== '<runtime>' && !isBuiltin(item.path) && !SERVER_RUNTIME_PACKAGES.includes(packageName(item.path))) unexpected.add(item.path);
  if (unexpected.size) throw new Error(`Server bundle has undeclared runtime packages: ${[...unexpected].join(', ')}`);
  return result;
}
