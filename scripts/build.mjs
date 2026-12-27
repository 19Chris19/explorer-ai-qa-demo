import { copyFileSync, cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { publicStaticFiles } from '../public-static-files.mjs';
import { addModulePreloads, moduleDependencies } from './build-static.mjs';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const output = join(root, 'dist');
rmSync(output, { recursive: true, force: true });
mkdirSync(output, { recursive: true });
cpSync(join(root, 'public'), join(output, 'public'), { recursive: true });
const files = publicStaticFiles(root);
const index = join(output, 'public/index.html');
writeFileSync(index, addModulePreloads(readFileSync(index, 'utf8'), moduleDependencies(root, files)));
for (const [url, [file]] of files) {
  if (!url.startsWith('/vendor/')) continue;
  const target = join(output, 'public', url);
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(join(root, file), target);
}
for (const file of [
  'model-selection.mjs', 'qa-admission-config.mjs', 'chat-presentation.cjs', 'source-preview.mjs', 'server.mjs', 'static-assets.mjs', 'public-static-files.mjs', 'provider-a-client.mjs', 'release-version.mjs', 'release-semver.txt', 'durable-task-bridge.mjs', 'task-watch-store.mjs', 'history-archive.mjs', 'maintenance-gate.mjs', 'session-mode-store.mjs', 'request-ledger.mjs', 'private-json-file.mjs', 'conversation-turn-queue.mjs', 'preview-admission.mjs', 'preview-gateway.mjs',
  'question-rotation.mjs', 'source-evidence.mjs', 'deployment-paths.mjs', 'package.json', 'package-lock.json', '.env.example',
]) {
  copyFileSync(join(root, file), join(output, file));
}
mkdirSync(join(output, 'scripts'), { recursive: true });
copyFileSync(join(root, 'scripts/maintenance.mjs'), join(output, 'scripts/maintenance.mjs'));
mkdirSync(join(output, 'deploy'), { recursive: true });
cpSync(join(root, 'deploy/macos'), join(output, 'deploy/macos'), { recursive: true });
console.log('Built dist/ (no credentials or runtime data).');
