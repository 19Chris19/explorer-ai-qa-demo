import assert from 'node:assert/strict';
import test from 'node:test';
import { openUi, until } from '../test-support/ui-harness.mjs';

const json = data => new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json' } });
const writes = view => view.requests.filter(row => ['POST', 'DELETE'].includes(row.options?.method));
const synthetic = { conversationId: 'synthetic-interactions', title: 'Synthetic history', updatedAt: 1 };
const path = '/api/qa/conversations/' + synthetic.conversationId;
const prior = 'Synthetic previous question';
const response = 'Synthetic answer with an excerpt.';
const history = (url, options) => {
  if (url === '/api/qa/archive/conversations') return json({ conversations: [] });
  if (url === '/api/qa/conversations') return json({ conversations: [synthetic] });
  if (url === path && options?.method !== 'DELETE') return json({ conversation: synthetic, messages: [
    { role: 'user', content: prior }, { role: 'assistant', content: response, complete: true },
  ] });
};
function input(view, text) {
  const draft = view.document.querySelector('#question');
  draft.value = text;
  draft.dispatchEvent(new view.window.Event('input', { bubbles: true }));
  return draft;
}

test('navigation toggle updates accessible state and restores it on a fresh page', async () => {
  const first = await openUi();
  let saved;
  try {
    const button = first.document.querySelector('#navToggle');
    assert.equal(button.getAttribute('aria-expanded'), 'true');
    button.click();
    assert.equal(button.getAttribute('aria-expanded'), 'false');
    assert.equal(button.getAttribute('aria-label'), '展开导航');
    assert.ok(first.document.body.classList.contains('nav-collapsed'));
    saved = first.window.localStorage.getItem('qa-ui-nav');
    assert.equal(saved, 'collapsed');
  } finally { first.close(); }
  const restored = await openUi({ setup: w => w.localStorage.setItem('qa-ui-nav', saved) });
  try {
    const button = restored.document.querySelector('#navToggle');
    assert.equal(button.getAttribute('aria-expanded'), 'false');
    button.click();
    assert.equal(button.getAttribute('aria-expanded'), 'true');
    assert.equal(button.getAttribute('aria-label'), '收起导航，专心聊天');
    assert.equal(restored.window.localStorage.getItem('qa-ui-nav'), 'open');
  } finally { restored.close(); }
});

test('shuffle replaces suggestions without filling or sending a draft', async () => {
  const view = await openUi();
  try {
    const ids = () => [...view.document.querySelectorAll('.suggestion-question')].map(node => node.dataset.questionId);
    const previous = ids();
    assert.ok(previous.length > 1);
    view.document.querySelector('#suggestionRefresh').click();
    assert.equal(ids().length, previous.length);
    assert.ok(ids().some(id => !previous.includes(id)));
    assert.equal(view.document.querySelector('#question').value, '');
    assert.deepEqual(writes(view), []);
  } finally { view.close(); }
});

test('empty composer recalls the last question and an oversized draft stays intact', async () => {
  const view = await openUi({ conversationId: synthetic.conversationId, fetchImpl: history });
  try {
    await until(() => view.document.querySelector('.message.user'));
    const draft = input(view, '');
    const up = () => draft.dispatchEvent(new view.window.KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true }));
    assert.equal(up(), false);
    assert.equal(draft.value, prior);
    input(view, 'keep this draft');
    assert.equal(up(), true);
    assert.equal(draft.value, 'keep this draft');
    const oversize = '问'.repeat(2007);
    input(view, oversize);
    const send = view.document.querySelector('#sendButton');
    assert.equal(send.disabled, true);
    assert.equal(draft.value, oversize);
    const count = view.document.querySelector('#composerCount');
    assert.equal(count.hidden, false);
    assert.match(count.textContent, /2000.*删减 7 字/u);
    view.document.querySelector('#askForm').dispatchEvent(new view.window.Event('submit', { bubbles: true, cancelable: true }));
    assert.deepEqual(writes(view), []);
    assert.equal(draft.value, oversize);
    input(view, oversize.slice(0, 2000));
    assert.equal(send.disabled, false);
  } finally { view.close(); }
});

test('history deletion requires confirmation and blur disarms it', async () => {
  let deleted = false;
  const view = await openUi({ fetchImpl(url, options) {
    if (url === path && options?.method === 'DELETE') { deleted = true; return json({ deleted }); }
    if (url === '/api/qa/conversations' && deleted) return json({ conversations: [] });
    return history(url, options);
  } });
  try {
    await until(() => view.document.querySelector('.conversation-delete'));
    const button = view.document.querySelector('.conversation-delete');
    assert.match(button.getAttribute('aria-label'), /Synthetic history/u);
    button.focus();
    button.click();
    assert.equal(button.textContent, '删除？');
    assert.deepEqual(writes(view), []);
    button.blur();
    assert.equal(button.classList.contains('is-confirming'), false);
    button.click();
    assert.deepEqual(writes(view), []);
    button.click();
    await until(() => !view.document.querySelector('.conversation-delete'));
    assert.deepEqual(writes(view).map(row => [row.url, row.options.method]), [[path, 'DELETE']]);
  } finally { view.close(); }
});

test('editing a question and asking about a selection only fill the draft', async () => {
  const rect = { top: 40, bottom: 60, left: 40, right: 180, width: 140, height: 20 };
  const view = await openUi({ conversationId: synthetic.conversationId, fetchImpl: history, setup(w) {
    w.localStorage.setItem('qa-ui-locale', 'en');
    w.Range.prototype.getClientRects = () => [rect];
    w.document.querySelector('#chatLog').getBoundingClientRect = () => ({ ...rect, top: 0, bottom: 500 });
  } });
  try {
    await until(() => view.document.querySelector('.message-quick'));
    const draft = view.document.querySelector('#question');
    view.document.querySelector('[aria-label="Edit and ask again"]').click();
    assert.equal(draft.value, prior);
    assert.equal(view.document.activeElement, draft);
    assert.deepEqual(writes(view), []);
    const answer = view.document.querySelector('.message.assistant .message-content');
    const range = view.document.createRange();
    range.selectNodeContents(answer);
    view.window.getSelection().removeAllRanges();
    view.window.getSelection().addRange(range);
    assert.equal(view.window.getSelection().toString(), response);
    view.document.dispatchEvent(new view.window.Event('selectionchange'));
    const toolbar = view.document.querySelector('.selection-copy-toolbar');
    assert.equal(toolbar.hidden, false);
    [...toolbar.querySelectorAll('button')].find(button => button.textContent === 'Ask about this').click();
    assert.equal(draft.value, `About “${response}”: ${prior}`);
    assert.equal(view.document.activeElement, draft);
    assert.deepEqual(writes(view), []);
  } finally { view.close(); }
});

test('answer actions stay out of the way until the answer settles', async () => {
  const task = { id: 'synthetic-live', conversationId: synthetic.conversationId, question: prior, status: 'running', lastEventId: 1 };
  const prefix = 'Synthetic live answer';
  const suffix = ' with all received text.';
  const received = prefix + suffix;
  let stream;
  const events = new Response(new ReadableStream({ start(controller) { stream = controller; } }), { headers: { 'Content-Type': 'text/event-stream' } });
  let copied, next = 0;
  const frames = new Map();
  const frameScheduler = { schedule(fn) { frames.set(++next, fn); return next; },
    cancel(id) { frames.delete(id); } };
  function tick() { for (const [id, fn] of [...frames]) if (frames.delete(id)) fn(); }
  const view = await openUi({ presentation: true, conversationId: synthetic.conversationId, frameScheduler, setup(w) {
    w.matchMedia = () => ({ matches: false });
    w.Element.prototype.animate = () => ({ finished: Promise.resolve(), cancel() {} });
    Object.defineProperty(w.navigator, 'clipboard', { value: { async writeText(text) { copied = text; } } });
  }, fetchImpl(url, options) {
    if (url === path) return json({ conversation: synthetic, messages: [] });
    if (url.startsWith('/api/qa/tasks?')) return json({ tasks: [task] });
    if (url === '/api/qa/tasks/' + task.id) return json({ task, snapshot: { events: [
      { id: 1, event: 'delta', data: { text: prefix } },
    ] } });
    if (url.startsWith('/api/qa/tasks/' + task.id + '/events?')) return events;
    return history(url, options);
  } });
  try {
    const answer = () => view.document.querySelector('.message.assistant .message-content')?.textContent;
    await until(() => { tick(); return answer() === prefix && view.requests.some(row => row.url.includes('/events?')); });
    const encoder = new TextEncoder();
    const emit = (id, event, data) => stream.enqueue(encoder.encode(`id: ${id}\nevent: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
    for (const [id, event, data] of [[2, 'delta', { text: suffix }], [3, 'sources', { sourceCount: 1 }], [4, 'process', { phase: 'knowledge', status: 'completed' }]]) {
      emit(id, event, data);
    }
    await until(() => { tick(); return view.document.querySelector('.chat-process [data-step-id="chat:knowledge"]'); });
    assert.ok(view.document.querySelector('.answer-trail[aria-hidden="true"]'));
    assert.equal(view.document.querySelector('.source-count, .answer-sources'), null);
    assert.equal(answer(), prefix, 'visible text is still behind the received answer');
    const copy = view.document.querySelector('.answer-copy');
    assert.ok(copy.hidden || copy.closest('.answer-tools').hidden);
    assert.equal(copied, undefined);
    emit(5, 'done', { source_count: 1 });
    emit(6, 'task.status', { status: 'succeeded' });
    stream.close();
    await until(() => { tick(); return !copy.hidden; });
    assert.equal(answer(), received);
    assert.equal(view.document.querySelector('.answer-trail'), null);
    assert.equal(view.document.querySelector('div.source-count').textContent, '检索资料 1 条');
    copy.click();
    await until(() => copied !== undefined);
    assert.equal(copied, received);
  } finally { view.close(); }
});
