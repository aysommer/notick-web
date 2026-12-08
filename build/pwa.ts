import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';

const publicAssets = [
  'manifest.webmanifest',
  'favicon.png',
  'icon-192.png',
  'icon-512.png',
  'icon-maskable-512.png',
];

export function pwa(): Plugin {
  return {
    name: 'notick-pwa',
    apply: 'build',
    async writeBundle(output, bundle) {
      const outDir = resolve(output.dir ?? 'dist');
      const files = [...Object.keys(bundle), ...publicAssets]
        .filter((name) => name !== 'index.html' && !name.endsWith('.map'))
        .sort();
      const worker = await readFile(new URL('../src/pwa/worker.js', import.meta.url), 'utf8');
      const shell = await readFile(resolve(outDir, 'index.html'), 'utf8');
      const hash = createHash('sha256').update(worker).update(shell);
      for (const file of files) {
        hash.update(file).update(await readFile(resolve(outDir, file)));
      }
      const version = hash.digest('hex').slice(0, 20);
      await writeFile(
        resolve(outDir, 'sw.js'),
        [
          `const BUILD_VERSION = ${JSON.stringify(version)};`,
          `const APP_SHELL = ${JSON.stringify(shell)};`,
          `const APP_FILES = ${JSON.stringify(files.map((file) => '/' + file))};`,
          worker,
        ].join('\n'),
      );
    },
  };
}
