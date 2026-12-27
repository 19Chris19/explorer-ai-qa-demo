import { existsSync } from 'node:fs';
import { join } from 'node:path';

export function publicStaticFiles(root) {
  const vendorFile = (bundled, dependency) => existsSync(join(root, bundled)) ? bundled : dependency;
  const staticFiles = new Map([
    ['/', ['public/index.html', 'text/html; charset=utf-8']],
    ['/styles.css', ['public/styles.css', 'text/css; charset=utf-8']],
    ['/chat-presentation.js', ['public/chat-presentation.js', 'text/javascript; charset=utf-8']],
    ['/chat-presentation.css', ['public/chat-presentation.css', 'text/css; charset=utf-8']],
    ['/chat-controls.js', ['public/chat-controls.js', 'text/javascript; charset=utf-8']],
    ['/chat-controls.css', ['public/chat-controls.css', 'text/css; charset=utf-8']],
    ['/chat.css', ['public/chat.css', 'text/css; charset=utf-8']],
    ['/main-shell.css', ['public/main-shell.css', 'text/css; charset=utf-8']],
    ['/site/logo.webp', ['public/site/logo.webp', 'image/webp']],
    ['/site/dm-sans-latin.woff2', ['public/site/dm-sans-latin.woff2', 'font/woff2']],
    ['/icons.svg', ['public/icons.svg', 'image/svg+xml']],
    ['/questions.json', ['public/questions.json', 'application/json; charset=utf-8']],
    ['/question-rotation.mjs', ['question-rotation.mjs', 'text/javascript; charset=utf-8']],
    ['/source-evidence.mjs', ['source-evidence.mjs', 'text/javascript; charset=utf-8']],
    ['/turn-lifecycle.mjs', ['public/turn-lifecycle.mjs', 'text/javascript; charset=utf-8']],
    ['/answer-process.mjs', ['public/answer-process.mjs', 'text/javascript; charset=utf-8']],
    ['/prompt-sparks.mjs', ['public/prompt-sparks.mjs', 'text/javascript; charset=utf-8']],
    ['/message-shape.mjs', ['public/message-shape.mjs', 'text/javascript; charset=utf-8']],
    ['/composer-shape.mjs', ['public/composer-shape.mjs', 'text/javascript; charset=utf-8']],
    ['/send-motion.mjs', ['public/send-motion.mjs', 'text/javascript; charset=utf-8']],
    ['/labels.mjs', ['public/labels.mjs', 'text/javascript; charset=utf-8']],
    ['/greeting.mjs', ['public/greeting.mjs', 'text/javascript; charset=utf-8']],
    ['/companion.mjs', ['public/companion.mjs', 'text/javascript; charset=utf-8']],
    ['/stream-reveal.mjs', ['public/stream-reveal.mjs', 'text/javascript; charset=utf-8']],
    ['/composer-controls.mjs', ['public/composer-controls.mjs', 'text/javascript; charset=utf-8']],
    ['/answer-copy.mjs', ['public/answer-copy.mjs', 'text/javascript; charset=utf-8']],
    ['/selection-copy.mjs', ['public/selection-copy.mjs', 'text/javascript; charset=utf-8']],
    ['/host-bridge.mjs', ['public/host-bridge.mjs', 'text/javascript; charset=utf-8']],
    ['/model-picker.js', ['public/model-picker.js', 'text/javascript; charset=utf-8']],
    ['/model-picker.css', ['public/model-picker.css', 'text/css; charset=utf-8']],
    ['/app.js', ['public/app.js', 'text/javascript; charset=utf-8']],
    ['/task-stream.mjs', ['public/task-stream.mjs', 'text/javascript; charset=utf-8']],
    ['/answer-markdown.js', ['public/answer-markdown.js', 'text/javascript; charset=utf-8']],
    ['/vendor/marked.umd.js', [vendorFile('public/vendor/marked.umd.js', 'node_modules/marked/lib/marked.umd.js'), 'text/javascript; charset=utf-8']],
    ['/vendor/purify.min.js', [vendorFile('public/vendor/purify.min.js', 'node_modules/dompurify/dist/purify.min.js'), 'text/javascript; charset=utf-8']],
  ]);

  for (const icon of ['compass-3-line', 'chat-3-line', 'shapes-line', 'cpu-line', 'cloud-line', 'trophy-line', 'clapperboard-line', 'graduation-cap-line', 'information-line']) {
    staticFiles.set(`/site/${icon}.svg`, [`public/site/${icon}.svg`, 'image/svg+xml']);
  }

  return staticFiles;
}
