import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { companionMarkup, createCompanion, wardrobe } from '../public/companion.mjs';

const christmas = new Date(2026, 11, 25, 10);
function fixture(options = {}) {
  const { window } = new JSDOM('<body></body>', { pretendToBeVisual: true });
  const timers = new Map(); let id = 0;
  window.setTimeout = (fn, ms) => { timers.set(++id, { fn, ms }); return id; };
  window.clearTimeout = key => timers.delete(key);
  const companion = createCompanion(window.document, { now: () => christmas, random: () => 0, reduced: () => true, ...options });
  window.document.body.append(companion.element);
  if (companion.bubble) window.document.body.append(companion.bubble);
  return { window, companion, fire(ms) { for (const [key, timer] of [...timers]) if (timer.ms === ms) { timers.delete(key); timer.fn(); } },
    close() { companion.destroy(); window.close(); } };
}

test('each day has several looks, led by the festival or the late hour', () => {
  assert.deepEqual(wardrobe(christmas).slice(0, 2), ['santa', 'antlers']);
  assert.equal(wardrobe(new Date(2027, 6, 20, 23, 30))[0], 'nightcap');
  assert.equal(wardrobe(new Date(2026, 8, 25, 20))[0], 'bunny');
  for (let month = 0; month < 12; month += 1) {
    const looks = wardrobe(new Date(2027, month, 12, 10));
    assert.ok(looks.length >= 5);
    for (const look of looks) assert.ok(companionMarkup({ look }).length > companionMarkup().length + 80, look);
  }
});

test('tapping greets first, then never repeats a trick within a round; quick taps make it dizzy', () => {
  const f = fixture({ onGift: () => {} });
  try {
    assert.equal(f.companion.tap(0), 'hello');
    const round = Array.from({ length: 11 }, (_, index) => { const trick = f.companion.tap((index + 1) * 9000); f.fire(6000); return trick; });
    assert.equal(new Set(round.filter(trick => trick !== 'open')).size, round.filter(trick => trick !== 'open').length);
    assert.ok(f.companion.bubble.textContent);
    let last; for (let index = 0; index < 5; index += 1) { last = f.companion.tap(900000 + index * 100, true); }
    assert.equal(last, 'dizzy');
  } finally { f.close(); }
});

test('the ring answers separately from the planet', () => {
  const f = fixture();
  try {
    assert.deepEqual([0, 1, 2, 3].map(index => f.companion.tap(index * 9000, true)), ['flick', 'hula', 'toss', 'flick']);
    f.window.document.querySelector('.cp-grip').dispatchEvent(new f.window.MouseEvent('click', { bubbles: true }));
    assert.match(f.companion.element.dataset.play, /hula/);
  } finally { f.close(); }
});

test('a gift waits to be opened and only calls back once', () => {
  let opened = 0;
  const f = fixture({ onGift: () => { opened += 1; } });
  try {
    f.companion.tap(0);
    let at = 0; while (f.companion.tap(at += 9000) !== 'gift') assert.ok(at < 200000);
    assert.equal(opened, 0); assert.equal(f.companion.holding(), 'gift');
    assert.equal(f.companion.tap(at + 3000), 'open');
    assert.equal(opened, 1); assert.equal(f.companion.holding(), '');
  } finally { f.close(); }
});

test('props follow the real phase, and an unavailable service keeps it asleep', () => {
  const f = fixture();
  try {
    f.companion.setState('searching'); assert.equal(f.companion.holding(), 'scope');
    f.companion.write(true); assert.equal(f.companion.holding(), 'pencil');
    f.companion.write(false); assert.equal(f.companion.holding(), 'scope');
    f.companion.setState('idle'); assert.equal(f.companion.holding(), '');
    f.companion.setAvailable(false);
    assert.equal(f.companion.element.dataset.mood, 'asleep');
    assert.equal(f.companion.tap(0), 'away'); assert.equal(f.companion.wake(), false);
    f.companion.setAvailable(true); assert.equal(f.companion.element.dataset.mood, '');
    f.fire(40000); assert.equal(f.companion.element.dataset.mood, 'asleep');
    assert.equal(f.companion.tap(0), 'wake');
  } finally { f.close(); }
});

test('the small status mark is silent and carries the matching prop', () => {
  const f = fixture({ plain: true });
  try {
    assert.equal(f.companion.element.getAttribute('aria-hidden'), 'true');
    f.companion.setState('retrieving'); assert.ok(f.companion.element.querySelector('.cp-prop').childNodes.length);
    f.companion.setState('done'); assert.equal(f.companion.element.querySelector('.cp-prop').childNodes.length, 0);
  } finally { f.close(); }
});
