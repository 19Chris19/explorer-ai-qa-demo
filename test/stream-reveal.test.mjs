import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { marked } from 'marked';
import { createStreamReveal, settleTail, softenTail } from '../public/stream-reveal.mjs';

function setup(options = {}) {
  let time = 0, id = 0;
  const frames = new Map(), timers = [], paints = [];
  const reveal = createStreamReveal(view => paints.push(view.text), {
    schedule(fn) { frames.set(++id, fn); return id; },
    cancel(key) { frames.delete(key); },
    now: () => time,
    later(fn, delay) { timers.push({ fn, at: time + delay }); },
    ...options,
  });
  function tick(ms, animate = true) {
    time += ms;
    for (const timer of timers.filter(timer => !timer.fired && timer.at <= time)) {
      timer.fired = true;
      timer.fn();
    }
    if (!animate) return;
    for (const [key, fn] of [...frames]) {
      if (frames.delete(key)) fn();
    }
  }
  return { reveal, paints, frames, tick };
}

test('random stream bursts render only prefixes and settle to the exact received value', async () => {
  const text = '合成三维场景 🌍 的相机轨迹需要重叠。 Point clouds 🧭 and silhouettes.\n'.repeat(7);
  const units = Array.from(text);
  let seed = 91;
  for (let run = 0; run < 8; run++) {
    const { reveal, paints, tick } = setup();
    for (let offset = 0; offset < units.length;) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      offset += 1 + seed % 51;
      reveal.push({ text: units.slice(0, offset).join('') });
      tick(16 + seed % 63);
    }
    const finished = reveal.finish();
    for (let i = 0; i < 50; i++) tick(16);
    await finished;
    assert.ok(paints.some(paint => paint.length > 0 && paint.length < text.length));
    assert.ok(paints.every(paint => text.startsWith(paint) && paint.isWellFormed()));
    assert.equal(paints.at(-1), text);
  }
});

test('Markdown markers stay out of the rendered partial answer', () => {
  const { reveal, paints, tick } = setup();
  const text = '## heading\n\n- item\n\n1. ordered\n\n**bold** and [1](https://example.com)\n';
  const dom = new JSDOM('');
  try {
    const body = dom.window.document.body;
    for (const prefix of Array.from(text, (_, index) => text.slice(0, index + 1))) {
      reveal.push({ text: prefix });
      tick(40);
    }
    while (paints.at(-1) !== text && paints.length < 250) tick(80);
    for (const paint of paints) {
      body.innerHTML = marked.parse(paint);
      assert.doesNotMatch(body.textContent, /\*\*|`|\[1\]\(|^\s*(?:#{1,6}|[-+*]|\d+\.)/mu, JSON.stringify(paint));
    }
    assert.equal(paints.at(-1), text);
  } finally { dom.window.close(); }
});

test('opening a code span does not flash raw backticks', () => {
  const { reveal, paints, tick } = setup();
  reveal.push({ text: 'before `' });
  for (let i = 0; i < 12; i++) tick(80);
  assert.ok(paints.some(paint => paint.startsWith('before')));
  assert.ok(paints.every(paint => !paint.includes('`')), JSON.stringify(paints));
});

test('a burst ending at a high surrogate is held until its emoji is complete', () => {
  const { reveal, paints, tick } = setup();
  const text = '一颗小行星 🪐';
  const at = text.length - 1;
  reveal.push({ text: text.slice(0, at) });
  for (let i = 0; i < 10; i++) tick(80);
  const beforeCompletion = [...paints];
  reveal.push({ text });
  for (let i = 0; i < 30; i++) tick(80);
  assert.equal(paints.at(-1), text);
  assert.ok(beforeCompletion.every(paint => paint.isWellFormed()));
});

test('finish settles by its limit with a live frame scheduler', async () => {
  const { reveal, paints, tick } = setup();
  const text = 'received '.repeat(55);
  reveal.push({ text });
  let complete = false;
  const finished = reveal.finish(400).then(() => { complete = true; });
  for (let i = 0; i < 25; i++) tick(16);
  await Promise.resolve();
  const completeAtLimit = complete;
  tick(250);
  await finished;
  assert.equal(completeAtLimit, true);
  assert.equal(paints.at(-1), text);
});

test('a timer settles finish even when animation frames never fire', async () => {
  const { reveal, paints, frames, tick } = setup();
  reveal.push({ text: 'background tab' });
  const finished = reveal.finish(80);
  tick(330, false);
  await finished;
  assert.deepEqual(paints, ['background tab']);
  assert.equal(frames.size, 0);
});

test('hold pauses reveal, releases normally, and a rewritten prefix snaps', () => {
  let held = false;
  const { reveal, paints, tick } = setup({ held: () => held });
  const text = 'original answer '.repeat(50);
  reveal.push({ text });
  tick(32);
  const before = paints.at(-1);
  held = true;
  tick(80);
  assert.equal(paints.at(-1), before);
  held = false;
  tick(80);
  assert.ok(paints.at(-1).length > before.length);
  reveal.push({ text: 'replacement has different earlier text' });
  assert.equal(paints.at(-1), 'replacement has different earlier text');
});

test('dispose settles an outstanding finish without painting after disposal', async () => {
  const { reveal, frames, paints, tick } = setup();
  reveal.push({ text: 'in progress' });
  const finished = reveal.finish();
  reveal.dispose();
  await finished;
  tick(1000);
  assert.equal(frames.size, 0);
  assert.deepEqual(paints, []);
});

test('instant mode shows each received value exactly and needs no frame', async () => {
  const { reveal, paints, frames } = setup({ instant: () => true });
  for (const text of ['**', '**next🌍**']) reveal.push({ text });
  await reveal.finish();
  assert.deepEqual(paints, ['**', '**next🌍**']);
  assert.equal(frames.size, 0);
});

test('softenTail preserves text and wraps only text in the final block', () => {
  const dom = new JSDOM('<main><p>Earlier <b>block</b></p><p>Tail <em>nested</em> 🌍</p></main>');
  try {
    const root = dom.window.document.querySelector('main');
    const before = root.textContent, first = root.firstElementChild.outerHTML;
    softenTail(root, 6);
    assert.equal(root.textContent, before);
    assert.equal(root.firstElementChild.outerHTML, first);
    assert.equal([...root.querySelectorAll('.ink')].map(span => span.textContent).join(''), 'sted 🌍');
    assert.equal(root.lastElementChild.querySelector('em').textContent, 'nested');
  } finally { dom.window.close(); }
});

test('tables appear by whole rows, never as raw pipes', () => {
  const rule = '| --- | --- |';
  assert.equal(settleTail('前文\n\n| 甲 | 乙'), '前文\n\n');
  assert.equal(settleTail('前文\n\n| 甲 | 乙 |\n'), '前文\n\n');
  assert.equal(settleTail('前文\n\n| 甲 | 乙 |\n| --- | -'), '前文\n\n');
  assert.equal(settleTail(`前文\n\n| 甲 | 乙 |\n${rule}\n| 1 | **半`), `前文\n\n| 甲 | 乙 |\n${rule}\n`);
  assert.equal(settleTail(`| 甲 | 乙 |\n${rule}\n| 1 | 2 |\n后文 **半`), `| 甲 | 乙 |\n${rule}\n| 1 | 2 |\n后文 **半**`);
  assert.equal(settleTail('```\n| 甲 |'), '```\n| 甲 |');
});

test('a single tilde stays visible when it arrives on its own line', () => {
  assert.equal(settleTail('范围\n~'), '范围\n~');
});
