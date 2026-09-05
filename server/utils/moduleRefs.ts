import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath, pathToFileURL } from 'url';

type ModuleRequire = ReturnType<typeof createRequire>;

/**
 * Resolve the directory of the current module in ESM (tsx), native ESM, and
 * esbuild CJS bundles where import.meta.url is empty/undefined.
 */
export function moduleDirectory(metaUrl?: string): string {
  if (metaUrl) {
    try {
      return path.dirname(fileURLToPath(metaUrl));
    } catch {
      // Bundled CJS may pass an invalid meta URL — fall through.
    }
  }

  // esbuild CJS bundles inject __dirname for the bundle entry graph.
  if (typeof __dirname !== 'undefined') {
    return __dirname;
  }

  return process.cwd();
}

/**
 * createRequire that works in ESM source and esbuild CJS production bundles.
 */
export function moduleRequire(metaUrl?: string): ModuleRequire {
  if (metaUrl) {
    try {
      return createRequire(metaUrl);
    } catch {
      // fall through
    }
  }

  return createRequire(path.join(process.cwd(), 'package.json'));
}

/**
 * True when this module file is the Node process entrypoint (CLI), not when
 * imported by another module (e.g. migrate.ts pulled into dist/server.cjs).
 */
export function isExecutedDirectly(metaUrl: string | undefined, argvEntry = process.argv[1]): boolean {
  if (!argvEntry) return false;

  if (metaUrl) {
    try {
      const entryUrl = pathToFileURL(path.resolve(argvEntry)).href;
      return metaUrl === entryUrl;
    } catch {
      // fall through for bundled output
    }
  }

  const base = path.basename(argvEntry);
  return /^migrate\.(?:[cm]?[jt]s)$/.test(base);
}
