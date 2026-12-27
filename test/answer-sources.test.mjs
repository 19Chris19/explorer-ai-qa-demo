import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { createAnswerProcess, createAnswerTrail } from '../public/answer-process.mjs';

const require = createRequire(import.meta.url);
const scripts = [join(dirname(require.resolve('marked')), 'marked.umd.js'),
  require.resolve('dompurify/dist/purify.min.js'), new URL('../public/chat-presentation.js', import.meta.url),
  new URL('../public/answer-markdown.js', import.meta.url)].map(file => readFileSync(file, 'utf8'));
const secret = 'PRIVATE_KEY';
const hidden = { type: 'knowledge', title: 'PRIVATE_TITLE', snippet: 'PRIVATE_EXCERPT',
  url: 'https://example.org/PRIVATE_URL', sources: [{ title: 'PRIVATE_FILE', snippet: 'PRIVATE_SNIPPET', url: 'https://example.org/PRIVATE_LINK' }] };
const marker = (number = 1, id = secret) => `[${number}](@context-ref?id=${id})`;
const knowledge = { [`context:${secret}`]: hidden, 'context:other': { type: 'knowledge' } };

function page(t, narrow = false) {
  const { window } = new JSDOM('<main><article><div class="message-content"></div></article></main>',
    { url: 'http://127.0.0.1', pretendToBeVisual: true, runScripts: 'outside-only' });
  const { document } = window;
  window.matchMedia = query => ({ matches: query.includes('reduced-motion') || narrow });
  for (const script of scripts) window.eval(script);
  const ui = window.ChatPresentation;
  t.after(() => { ui.closeCard(); window.close(); });
  const article = document.querySelector('article');
  const body = article.firstElementChild;
  const render = (text, citationMap = knowledge) => window.ImaAnswerMarkdown.updateAnswerElement(body, text,
    { citationMap, presentation: 'chat_v1' });
  const passages = mark => {
    mark.click();
    return [...document.querySelectorAll('.chat-citation-card .chat-passage')];
  };
  return { window, document, ui, article, body, render, passages };
}

const passages = [
  ['after a full stop', `无关句。保留这一句。${marker()}`, ['保留这一句。']],
  ['before a full stop', `无关句。保留这一句${marker()}。`, ['保留这一句']],
  ['after a comma with two distinct marks', `第一段说明，${marker()}第二段说明${marker(2, 'other')}。`,
    ['第一段说明，', '第二段说明']],
  ['consecutive marks', `这个句子有两项依据${marker()}${marker(2, 'other')}。`,
    ['这个句子有两项依据', '这个句子有两项依据']],
  ['list item', `- 不相关项目\n- 当前项目${marker()}`, ['当前项目']],
  ['table cell', `| A | B |\n| --- | --- |\n| 不相关 | 当前单元格${marker()} |`, ['当前单元格']],
  ['heading', `## 当前标题${marker()}`, ['当前标题']],
  ['sentence-leading mark', `${marker()}这句有依据。另一句无关。`, ['这句有依据。']],
  ['English full stops', `An unrelated sentence. The supported sentence.${marker()}`, ['The supported sentence.']],
  ['bold and inline code', `无关句。**选择** \`pose\` 确认轨迹${marker()}。`, ['选择 pose 确认轨迹']],
];

for (const [label, markdown, expected] of passages) test(`extracts cited passage ${label}`, t => {
  const p = page(t);
  p.render(markdown);
  const actual = [...p.body.querySelectorAll('[data-cited]')].map(mark => {
    const value = p.passages(mark).find(row => row.getAttribute('aria-current') === 'true')?.textContent;
    p.ui.closeCard();
    return value;
  });
  assert.deepEqual(actual, expected);
});

test('knowledge card shows all occurrences, jumps and closes, and restores focus from a touch card', t => {
  const p = page(t, true);
  p.render(`第一处依据${marker()}。\n\n第二处依据${marker()}。`);
  const marks = [...p.body.querySelectorAll('sup')];
  const [one, two] = marks.map(mark => mark.querySelector('button'));
  const rows = p.passages(two);
  assert.deepEqual(rows.map(row => row.textContent), ['第一处依据', '第二处依据']);
  assert.deepEqual(rows.map(row => row.getAttribute('aria-current')), [null, 'true']);
  const sheet = p.document.querySelector('.chat-citation-pop[aria-modal="true"]');
  assert.ok(sheet.contains(rows[1]));
  let jumped;
  marks[0].scrollIntoView = options => { jumped = options; };
  rows[0].click();
  assert.equal(p.document.querySelector('.chat-citation-card'), null);
  assert.equal(jumped.block, 'center');
  assert.equal(one.getAttribute('aria-expanded'), 'false');
  p.passages(two);
  p.document.dispatchEvent(new p.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  assert.equal(p.document.querySelector('.chat-citation-pop'), null);
  assert.equal(two.getAttribute('aria-expanded'), 'false');
  assert.equal(p.document.activeElement, two);
});

test('reference list combines matching URLs and preserves privacy and accessible disclosure state', t => {
  const p = page(t);
  const url = 'https://example.org/capture';
  const title = '<img src=x onerror=alert(1)> paper';
  const web = { type: 'web', sources: [{ url, title }] };
  p.render(`采集指南${marker()}。\n\n第一处[2](@index-ref?id=a)。第二处[3](@index-ref?id=b)。再引用[2](@index-ref?id=a)。未知[9](@index-ref?id=unknown)。`, {
    ...knowledge, 'index:a': web, 'index:b': web, 'index:unused': { type: 'web', sources: [{ url: 'https://example.org/unused', title: 'Unused title' }] },
  });
  p.article.append(...p.ui.renderSources(p.article, 9));
  const toggle = p.article.querySelector('button.source-count');
  const panel = p.article.querySelector('.answer-sources');
  assert.equal(toggle.textContent, '参考资料 2');
  assert.equal(toggle.getAttribute('aria-expanded'), 'false');
  assert.equal(panel.inert, true);
  toggle.click();
  assert.equal(toggle.getAttribute('aria-expanded'), 'true');
  assert.equal(panel.inert, false);
  const [local, remote] = panel.querySelectorAll('.answer-source');
  assert.equal(panel.querySelectorAll('.answer-source').length, 2);
  assert.equal(local.querySelector('strong').textContent, '“采集指南”');
  assert.equal(local.querySelector('a'), null);
  assert.equal(remote.querySelector('.answer-source-number').textContent, '2 3');
  assert.equal(remote.querySelector('small').textContent, 'example.org · 3 处引用');
  assert.equal(remote.querySelector('strong').textContent, title);
  assert.equal(remote.querySelector('img'), null);
  const external = remote.querySelector('a');
  assert.equal(external.href, url);
  assert.equal(external.target, '_blank');
  assert.deepEqual([...external.relList], ['noopener', 'noreferrer']);
  assert.doesNotMatch(panel.outerHTML, /Unused title|example\.org\/unused/u);
  toggle.click();
  assert.equal(toggle.getAttribute('aria-expanded'), 'false');
  assert.equal(panel.inert, true);
  const citation = p.body.querySelector('.chat-citation-knowledge');
  assert.equal(citation.dataset.ref, '1');
  assert.equal(citation.querySelector('a'), null);
  assert.equal(p.body.querySelector('.chat-citation-unknown').querySelector('button, a'), null);
  p.passages(citation.querySelector('button'));
  assert.doesNotMatch(p.document.documentElement.outerHTML, /PRIVATE/u);
});

test('live trail rolls its count, deduplicates sites, and cancels all scheduled work on remove', t => {
  const p = page(t);
  const frames = new Map(), timers = new Map();
  let id = 0, now = 0;
  const schedule = queue => fn => { queue.set(++id, fn); return id; };
  const cancel = queue => key => queue.delete(key);
  const globals = { ChatPresentation: p.ui, requestAnimationFrame: schedule(frames),
    cancelAnimationFrame: cancel(frames), performance: { now: () => now },
    setTimeout: schedule(timers), clearTimeout: cancel(timers) };
  for (const [key, value] of Object.entries(globals)) {
    const saved = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, writable: true, configurable: true });
    t.after(() => saved ? Object.defineProperty(globalThis, key, saved) : delete globalThis[key]);
  }
  const runNext = queue => {
    const [key, fn] = queue.entries().next().value;
    queue.delete(key); fn(now);
  };
  const trail = createAnswerTrail(p.article);
  const site = (...urls) => ({ type: 'web', sources: urls.map(url => ({ url })) });
  trail.update({ count: 6, citationMap: { first: site('https://www.alpha.test/a', 'https://alpha.test/b', 'https://beta.test', 'bad',
    'https://user:password@private.test', 'https://gamma.test/?token=abc') } });
  const read = selector => p.article.querySelector(selector).textContent;
  assert.equal(p.article.querySelector('.answer-trail').getAttribute('aria-hidden'), 'true');
  now = 150; runNext(frames);
  assert.ok(parseInt(read('.answer-trail-total')) > 0 && parseInt(read('.answer-trail-total')) < 6);
  now = 520; runNext(frames);
  assert.equal(read('.answer-trail-total'), '6 条');
  assert.equal(read('.answer-trail-name'), 'alpha.test');
  runNext(timers);
  assert.equal(read('.answer-trail-name'), 'beta.test');
  trail.update({ count: 15, citationMap: { next: site('https://charlie.test', 'https://delta.test', 'https://echo.test',
    'https://foxtrot.test', 'https://beta.test/again') } });
  assert.equal(read('.answer-trail-sites'), 'ABCD+2');
  runNext(timers);
  assert.equal(read('.answer-trail-name'), 'charlie.test');
  assert.equal(frames.size, 1);
  assert.equal(timers.size, 1);
  trail.remove();
  assert.equal(p.article.querySelector('.answer-trail'), null);
  assert.equal(frames.size + timers.size, 0);
});

test('live completed steps show elapsed time and facts while restored steps omit invented times', t => {
  const p = page(t);
  const saved = Object.getOwnPropertyDescriptor(globalThis, 'ChatPresentation');
  globalThis.ChatPresentation = p.ui;
  t.after(() => saved ? Object.defineProperty(globalThis, 'ChatPresentation', saved) : delete globalThis.ChatPresentation);
  const facts = { knowledge_source_count: 9, web_source_count: 6 };
  const history = ['knowledge', 'web', 'answer'].map(phase => ({ phase, status: 'completed' }));
  const steps = process => [...process.querySelectorAll('li')].map(item => item.textContent);
  const live = createAnswerProcess(p.article);
  live.start(100);
  live.push(history[0], 1600);
  live.push(history[1], 1500);
  live.push(history[2]);
  live.settle('done', facts);
  assert.deepEqual(steps(p.article), ['资料检索 · 已完成 · 9 条资料 · 1.5 秒', '联网搜索 · 已完成 · 6 条资料 · 0.0 秒', '回答生成 · 已完成']);
  const restored = p.document.createElement('article');
  createAnswerProcess(restored, { history, facts });
  assert.deepEqual(steps(restored), ['资料检索 · 已完成 · 9 条资料', '联网搜索 · 已完成 · 6 条资料', '回答生成 · 已完成']);
  assert.equal(restored.querySelector('details').open, false);
});

test('reference list merges a shared URL across single-page and multi-page citations', t => {
  const p = page(t);
  const shared = { url: 'https://example.org/shared', title: 'Shared page' };
  const companion = { url: 'https://example.org/companion', title: 'Companion page' };
  p.render('同一网页[1](@index-ref?id=a)。两个网页[2](@index-ref?id=b)。', {
    'index:a': { type: 'web', sources: [shared] },
    'index:b': { type: 'web', sources: [shared, companion] },
  });
  p.article.append(...p.ui.renderSources(p.article, 2));
  assert.deepEqual([...p.article.querySelectorAll('.answer-source')].map(row => [
    row.querySelector('strong').textContent, row.querySelector('.answer-source-number').textContent,
  ]), [['Shared page', '1 2'], ['Companion page', '2']]);
});
