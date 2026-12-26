import test from 'node:test';
import assert from 'node:assert/strict';
import { openUi } from '../test-support/ui-harness.mjs';

test('homepage offers three editable suggestions after the composer without submitting', async () => {
  const ui = await openUi();
  try {
    const { document, window, requests } = ui;
    const form = document.querySelector('#askForm');
    const strip = document.querySelector('#suggestionStrip');
    const suggestions = [...strip.querySelectorAll('.suggestion-question')];
    assert.equal(suggestions.length, 3);
    assert.equal(new Set(suggestions.map(item => item.dataset.questionId)).size, 3);
    assert.ok(form.compareDocumentPosition(strip) & window.Node.DOCUMENT_POSITION_FOLLOWING);
    suggestions[1].click();
    assert.equal(document.querySelector('#question').value, suggestions[1].dataset.question);
    assert.notEqual(document.activeElement, document.querySelector('#question'));
    assert.equal(requests.some(item => item.options?.method === 'POST'), false);
  } finally { ui.close(); }
});

test('header keeps new chat and history one tap away and offers no unfinished controls', async () => {
  const ui = await openUi();
  try {
    const { document } = ui;
    const actions = document.querySelector('.header-actions');
    const history = actions.querySelector('#showHistory');
    assert.ok(actions.querySelector('#newChat'));
    history.click();
    assert.equal(document.querySelector('#historySidebar').hidden, false);
    assert.equal(history.getAttribute('aria-expanded'), 'true');
    history.click();
    assert.equal(document.querySelector('#historySidebar').hidden, true);
    assert.equal(history.getAttribute('aria-expanded'), 'false');
    assert.equal(document.querySelector('#micButton, #communityDialog'), null);
    assert.deepEqual([...document.querySelectorAll('.menu-links a')].map(link => link.pathname),
      ['/19Chris19/explorer-ai-qa-demo', '/19Chris19/ima-qa-web-agent', '/19Chris19/IMApy']);
  } finally { ui.close(); }
});

test('header and menu theme switches share the same saved preference', async () => {
  const ui = await openUi();
  try {
    const quick = ui.document.querySelector('#themeQuickToggle');
    const menu = ui.document.querySelector('#darkModeButton');
    quick.click();
    assert.equal(ui.document.body.classList.contains('dark'), true);
    assert.equal(quick.getAttribute('aria-pressed'), 'true');
    assert.equal(menu.getAttribute('aria-pressed'), 'true');
    assert.equal(ui.window.localStorage.getItem('qa-ui-dark'), 'true');
    menu.click();
    assert.equal(ui.document.body.classList.contains('dark'), false);
    assert.equal(quick.getAttribute('aria-pressed'), 'false');
    assert.equal(ui.window.localStorage.getItem('qa-ui-dark'), 'false');
  } finally { ui.close(); }
});

test('a page opened while the service is away recovers without a reload', async () => {
  let online = false, catalogReads = 0;
  const ui = await openUi({ fetchImpl: url => {
    if (url.startsWith('/api/qa/chat-capabilities')) {
      catalogReads += 1;
      if (!online) return { ok: false, status: 503, json: async () => ({}) };
    }
    return url === '/api/qa/health' && !online ? { ok: false, json: async () => ({ connected: false }) } : undefined;
  } });
  try {
    const { document, window } = ui;
    const note = document.querySelector('#composerAccessNote');
    assert.match(note.textContent, /暂时连不上/u);
    for (let i = 0; i < 100 && catalogReads < 2; i++) await new Promise(resolve => setTimeout(resolve, 5));
    assert.equal(catalogReads, 2);
    online = true;
    window.dispatchEvent(new window.Event('online'));
    for (let i = 0; i < 100 && !note.hidden; i++) await new Promise(resolve => setTimeout(resolve, 5));
    assert.equal(note.hidden, true);
    assert.equal(document.querySelector('#menuConnection').textContent, '可以提问');
    assert.equal(catalogReads, 3);
  } finally { ui.close(); }
});
