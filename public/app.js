import { createQuestionRotation } from './question-rotation.mjs';
import { createPromptSparks } from './prompt-sparks.mjs';
import { inspectSourceEvidence } from './source-evidence.mjs';
import { lifecycleView, taskLifecycleTiming, elapsedLifecycleTiming } from './turn-lifecycle.mjs';
import { createAnswerProcess, createAnswerTrail } from './answer-process.mjs';
import { createMessageShapes } from './message-shape.mjs';
import { resizeComposer, observeComposerWidth } from './composer-shape.mjs';
import { canStillAnswer, composerControlState, providerAccessState } from './composer-controls.mjs';
import { createAnswerCopy } from './answer-copy.mjs';
import { createSelectionCopy } from './selection-copy.mjs';
import { createHostBridge } from './host-bridge.mjs';
import { createTaskClient, createTaskStore, isTerminalTask, createFrameUpdater } from './task-stream.mjs';
import { playSendMotion } from './send-motion.mjs';
import { labels } from './labels.mjs';
import { greeting, occasion, subtitle } from './greeting.mjs';
import { createCompanion } from './companion.mjs';
import { createStreamReveal, softenTail } from './stream-reveal.mjs';

const assetPrefix = document.querySelector('meta[name="qa-asset-prefix"]')?.content || '';
const sitePath = path => `${assetPrefix}${path}`;
const storageKey = key => `${document.querySelector('meta[name="qa-storage-namespace"]')?.content || ''}${key}`;
const taskStore = createTaskStore({
  getItem: key => localStorage.getItem(key), setItem: (key, value) => localStorage.setItem(key, value),
}, storageKey('qa-task-identities-v1'));
const taskClient = createTaskClient({ path: sitePath, store: taskStore });
let hostBridge = null;
const answerCopies = new WeakMap();

const log = document.querySelector('#chatLog');
const main = document.querySelector('#main');
const list = document.querySelector('#conversationList');
const question = document.querySelector('#question');
const form = document.querySelector('#askForm');
const messageShapes = createMessageShapes();
document.fonts?.ready.then(() => { messageShapes.refresh(); scrollBottom(); });
const connection = document.querySelector('#connection');
const menuConnection = document.querySelector('#menuConnection');
const requestStatus = document.querySelector('#requestStatus');
const sendButton = document.querySelector('#sendButton');
const history = document.querySelector('#historySidebar');
const historySearch = document.querySelector('#historySearch');
const moreToggle = document.querySelector('#moreToggle');
const moreMenu = document.querySelector('#moreMenu');
const suggestionStrip = document.querySelector('#suggestionStrip');
const suggestionList = document.querySelector('#suggestionList');
const suggestionMotion = { expand: 520, flight: 620, settle: 420 };
const spring = 'cubic-bezier(.22, 1, .36, 1)';
const questionLimit = 2000;
const composerCount = document.querySelector('#composerCount');
const navToggle = document.querySelector('#navToggle');
const companion = createCompanion(document, { reduced: reducedMotion, locale: () => ui.locale, onGift: () => {
  const cards = [...suggestionList.querySelectorAll('.suggestion-question')];
  if (!cards.length || question.value.trim()) return false;
  cards[Math.floor(Math.random() * cards.length)].click();
} });
const companionPerch = document.querySelector('#companionPerch');
companionPerch.append(companion.element, companion.bubble);
const phone = window.matchMedia('(max-width:640px)');
const webSearchButton = document.querySelector('#webSearchButton');
const readCatalog = id => api(sitePath('/api/qa/chat-capabilities') + (id ? '?conversationId=' + encodeURIComponent(id) : ''),
  { signal: AbortSignal.timeout(15000) });
const modelPicker = globalThis.ChatModelPicker.create({mount:document.querySelector('.composer-tools'),
  // Without a catalog no question can be sent, so one dropped read is retried.
  load: async id => { try { return await readCatalog(id); } catch { return readCatalog(id); } },
  notice: text => status(text, true), webRequested: () => state.webRequested, locale: () => ui.locale});

const webIntentLabel = document.querySelector('#webIntentLabel');
const composerSparks = createPromptSparks(document.querySelector('#composerSparks'), { root: form });
const accessNote = document.querySelector('#composerAccessNote');
const composerWrap = document.querySelector('#composerWrap');
const composerFloatActions = document.querySelector('#composerFloatActions');
const jumpLatest = document.querySelector('#jumpLatest');
const queuedTurns = document.querySelector('#queuedTurns');
const state = {
  conversationId: sessionStorage.getItem(storageKey('qa-native-conversation-id')) || taskStore.list().at(-1)?.conversationId || '',
  legacyMode: false, busy: false, controller: null, webIntentSupported: false, webRequested: false, access: 'checking',
  activeWebRequest: false, webRequestState: 'idle',
  queuedJobs: [], queueSubmitting: false, preparing: false, submissionPhase: '', activeQueuedId: '',
  questionBank: [], questionRotation: null, currentSuggestions: null, carouselTimer: 0, carouselHover: false, carouselFocus: false, suggestionSelected: false, composing: false,
  followLatest: true, recoveryRequired: false, nextQuestionInNewChat: false, openingConversation: false,
  durableTasksSupported: false, activeTask: null, viewEpoch: 0, completedTasks: new Set(), queueTimer: 0,
};
const latestControl = window.ChatControls.latest({ log, button: jumpLatest,
  following: () => state.followLatest, setFollowing: value => { state.followLatest = value; },
  hasContent: () => !main.classList.contains('is-empty'),
});
const retryControls = new Set();
const userMessageActions = new WeakMap();
let conversationItems = [];
let archiveConversationId = '';
let historyLoadError = false;
let suggestionFlight = null;
let suggestionTextMotion = null;
let suggestionLandingMotion = null;
let composerResizeMotion = null;
let activeSendMotion = null;
let pendingQueueProjection = null;
let welcomeAnchorHeld = false;
let exitingWelcome = null;
let webStateTimer = 0;
let healthTimer = 0;
let pageHidden = false;
const ui = {
  locale: localStorage.getItem(storageKey('qa-ui-locale')) === 'en' ? 'en' : 'zh',
  color: ['blue', 'teal', 'graphite'].includes(localStorage.getItem(storageKey('qa-ui-color'))) ? localStorage.getItem(storageKey('qa-ui-color')) : 'blue',
  dark: localStorage.getItem(storageKey('qa-ui-dark')) === 'true',
  nav: localStorage.getItem(storageKey('qa-ui-nav')) !== 'collapsed',
};
function t(key) { return labels[ui.locale][key] || key; }

const selectionCopy = createSelectionCopy(log, { getLabel: t, onAsk: askAboutSelection });
applyPreferences();
resizeQuestion();
observeComposerWidth(question, resizeQuestion);
document.fonts?.ready.then(resizeQuestion);

function applyPreferences() {
  selectionCopy.refresh();
  document.documentElement.lang = ui.locale === 'zh' ? 'zh-CN' : 'en';
  document.body.dataset.color = ui.color;
  document.body.classList.toggle('dark', ui.dark);
  document.querySelector('meta[name="theme-color"]').content = ui.dark ? '#151e2b' : '#ffffff';
  document.querySelectorAll('[data-i18n]').forEach(element => { element.textContent = t(element.dataset.i18n); });
  document.querySelector('#languageValue').textContent = ui.locale === 'zh' ? '中文' : 'English';
  document.querySelector('#darkModeButton').setAttribute('aria-pressed', String(ui.dark));
  const themeQuickToggle = document.querySelector('#themeQuickToggle');
  themeQuickToggle.setAttribute('aria-pressed', String(ui.dark));
  themeQuickToggle.setAttribute('aria-label', t(ui.dark ? 'toLight' : 'toDark'));
  themeQuickToggle.title = t(ui.dark ? 'toLight' : 'toDark');
  document.querySelectorAll('[data-color-option]').forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.colorOption === ui.color));
  });
  document.body.classList.toggle('nav-collapsed', !ui.nav);
  navToggle.setAttribute('aria-expanded', String(ui.nav));
  navToggle.setAttribute('aria-label', t(ui.nav ? 'hideNav' : 'showNav'));
  navToggle.title = t(ui.nav ? 'hideNav' : 'showNav');
  companion.element.setAttribute('aria-label', t('companion'));
  companion.element.title = '';
  updateQuestionPlaceholder();
  modelPicker.render();
  updateSendButton();
  renderQueue();
  historySearch.placeholder = t('searchHistory');
  for (const message of log.querySelectorAll('.message.assistant')) answerCopies.get(message)?.control.refresh();
  historySearch.setAttribute('aria-label', t('searchHistory'));
  moreToggle.setAttribute('aria-label', t('moreOptions'));
  moreToggle.title = t('moreOptions');
  for (const [id, key] of [['#newChat', 'newChat'], ['#showHistory', 'recentChats']]) {
    const button = document.querySelector(id);
    button.setAttribute('aria-label', t(key));
    button.title = t(key);
  }
  moreMenu.setAttribute('aria-label', t('moreOptions'));
  history.setAttribute('aria-label', t('recentChats'));
  document.querySelector('#historyClose').setAttribute('aria-label', t('historyClose'));
  document.querySelector('#historyClose').title = t('historyClose');
  updateWebIntentControl();
  renderSuggestions();
  updateFloatingControls();
  hostBridge?.preferences({ locale: ui.locale, dark: ui.dark, color: ui.color });
}

function updateQuestionPlaceholder() {
  question.placeholder = main.classList.contains('is-empty') ? t('placeholder') : t('followUp');
}

function closeMore({ restore = false } = {}) {
  const ownedFocus = moreMenu.contains(document.activeElement);
  moreMenu.hidden = true;
  moreToggle.setAttribute('aria-expanded', 'false');
  if (restore && ownedFocus) restoreHeaderFocus();
}

function closeHistory({ restore = false } = {}) {
  const ownedFocus = history.contains(document.activeElement);
  history.hidden = true;
  document.querySelector('#showHistory').setAttribute('aria-expanded', 'false');
  if (restore && ownedFocus) restoreHeaderFocus(document.querySelector('#showHistory'));
}

function restoreHeaderFocus(target = moreToggle) {
  if (document.body.classList.contains('qa-embedded')) hostBridge?.returnFocus();
  else target.focus();
}

navToggle.addEventListener('click', () => {
  const moving = [log.firstElementChild, document.querySelector('#composerExpanded'), document.querySelector('.top-nav')].filter(Boolean);
  const before = moving.map(element => element.getBoundingClientRect().left);
  ui.nav = !ui.nav;
  localStorage.setItem(storageKey('qa-ui-nav'), ui.nav ? 'open' : 'collapsed');
  applyPreferences();
  if (reducedMotion()) return;
  moving.forEach((element, index) => {
    const shift = before[index] - element.getBoundingClientRect().left;
    if (Math.abs(shift) > 1) element.animate?.([{ transform: `translateX(${shift}px)` }, { transform: 'none' }], { duration: 460, easing: spring });
  });
});
document.querySelector('#suggestionRefresh').addEventListener('click', () => { renderSuggestions(true); companion.play('hop'); });

function askAboutSelection(text) {
  const excerpt = text.replace(/\s+/gu, ' ').trim();
  const lead = t('quoteLead').replace('{text}', () => excerpt.length > 160 ? `${excerpt.slice(0, 160)}…` : excerpt);
  setDraft(lead + question.value);
}

function setDraft(text) {
  interruptSendMotion(); clearSuggestionMotion();
  question.value = text;
  resizeQuestion({ animate: true }); updateSendButton();
  question.focus({ preventScroll: true });
  question.setSelectionRange(text.length, text.length);
}

// The planet watches the pointer, then the words being written.
let gazeFrame = 0;
document.addEventListener('pointermove', event => {
  if (gazeFrame || event.pointerType !== 'mouse' || !main.classList.contains('is-empty') || question.value) return;
  gazeFrame = requestAnimationFrame(() => {
    companion.wake();
    gazeFrame = 0;
    const box = companion.element.getBoundingClientRect();
    companion.look((event.clientX - box.left - box.width / 2) / 260, (event.clientY - box.top - box.height / 2) / 200);
  });
}, { passive: true });

document.querySelector('#newChat').addEventListener('click', async () => {
  interruptSendMotion();
  try {
    if (!await openNewConversation()) return;
    closeMore();
    closeHistory();
    if (!window.matchMedia?.('(pointer: coarse)')?.matches) question.focus({ preventScroll: true });
  } catch (error) { status(userError(error), true); closeMore(); }
});
moreToggle.addEventListener('click', event => {
  closeHistory();
  if (!moreMenu.hidden) return closeMore();
  moreMenu.hidden = false;
  moreToggle.setAttribute('aria-expanded', 'true');
  if (event.detail === 0) document.querySelector('#languageButton').focus();
});
document.querySelector('#showHistory').addEventListener('click', event => {
  closeMore();
  if (!history.hidden) return closeHistory({ restore: true });
  history.hidden = false;
  document.querySelector('#showHistory').setAttribute('aria-expanded', 'true');
  // A keyboard should not cover the list on a phone before anyone asks to search.
  if (event.detail && window.matchMedia('(hover: none)').matches) document.querySelector('#historyClose').focus({ preventScroll: true });
  else historySearch.focus();
});
document.querySelector('#historyClose').addEventListener('click', () => closeHistory({ restore: true }));
historySearch.addEventListener('input', renderConversationList);
document.querySelector('#languageButton').addEventListener('click', () => {
  ui.locale = ui.locale === 'zh' ? 'en' : 'zh';
  localStorage.setItem(storageKey('qa-ui-locale'), ui.locale);
  applyPreferences();
  if (main.classList.contains('is-empty')) welcome();
  renderConversationList();
  void checkHealth();
});
document.querySelectorAll('[data-color-option]').forEach(button => button.addEventListener('click', () => {
  ui.color = button.dataset.colorOption;
  localStorage.setItem(storageKey('qa-ui-color'), ui.color);
  applyPreferences();
}));
function toggleDarkMode() {
  ui.dark = !ui.dark;
  localStorage.setItem(storageKey('qa-ui-dark'), String(ui.dark));
  applyPreferences();
}
document.querySelector('#darkModeButton').addEventListener('click', toggleDarkMode);
document.querySelector('#themeQuickToggle').addEventListener('click', toggleDarkMode);
window.addEventListener('pagehide', () => {
  pageHidden = true;
  clearTimeout(healthTimer);
  composerSparks.setActive(false);
  clearSuggestionMotion();
  composerResizeMotion?.cancel();
  composerResizeMotion = null;
});
window.addEventListener('pageshow', () => { pageHidden = false; updateWebIntentControl(); recheckHealth(); });
webSearchButton.addEventListener('click', () => {
  if (!state.webIntentSupported) return;
  state.webRequested = !state.webRequested;
  updateWebIntentControl();
});
suggestionStrip.addEventListener('pointerenter', () => { state.carouselHover = true; updateCarouselTimer(); });
suggestionStrip.addEventListener('pointerleave', () => { state.carouselHover = false; updateCarouselTimer(); });
suggestionStrip.addEventListener('focusin', () => { state.carouselFocus = true; updateCarouselTimer(); });
suggestionStrip.addEventListener('focusout', event => {
  if (!suggestionStrip.contains(event.relatedTarget)) { state.carouselFocus = false; updateCarouselTimer(); }
});
suggestionList.addEventListener('click', event => {
  const button = event.target.closest('[data-question-id]');
  if (!button || state.suggestionSelected || state.composing || question.value.trim()) return;
  const sourceText = button.querySelector('.suggestion-text') || button;
  const source = sourceText.getBoundingClientRect();
  const computed = window.getComputedStyle(sourceText);
  const style = { font: computed.font, fontSize: computed.fontSize, lineHeight: computed.lineHeight, color: computed.color };
  clearSuggestionMotion();
  holdWelcomeAnchor();
  if (!reducedMotion()) button.classList.add('is-flying');
  question.value = button.dataset.question;
  const target = resizeQuestion({ animate: true, duration: suggestionMotion.expand, captureTarget: true });
  updateSendButton();
  if (!window.matchMedia?.('(pointer: coarse)')?.matches) {
    question.focus({ preventScroll: true });
    question.setSelectionRange(question.value.length, question.value.length);
  }
  state.suggestionSelected = true;
  updateSuggestionVisibility();
  updateCarouselTimer();
  animateSuggestionSelection(button.dataset.question, source, style, target);
});
question.addEventListener('focus', updateCarouselTimer);
question.addEventListener('blur', updateCarouselTimer);
question.addEventListener('keydown', event => {
  interruptSuggestionMotion(); interruptSendMotion();
  if (event.key !== 'ArrowUp' || question.value || event.isComposing) return;
  const last = [...log.querySelectorAll('.message.user .message-content')].at(-1)?.textContent;
  if (last) { event.preventDefault(); setDraft(last); }
});
question.addEventListener('pointerdown', () => { interruptSuggestionMotion(); interruptSendMotion(); });
question.addEventListener('compositionstart', () => { clearSuggestionMotion(); interruptSendMotion(); state.composing = true; updateCarouselTimer(); });
question.addEventListener('compositionend', () => { state.composing = false; updateSuggestionVisibility(); updateCarouselTimer(); });
question.addEventListener('input', () => {
  if (question.value.trim()) holdWelcomeAnchor();
  interruptSuggestionMotion();
  interruptSendMotion();
  if (state.suggestionSelected && !question.value.trim()) {
    state.suggestionSelected = false;
    clearSuggestionMotion();
    renderSuggestions();
  }
  updateSuggestionVisibility();
  resizeQuestion({ animate: true }); updateSendButton(); updateCarouselTimer();
  companion.wake();
  companion.write(question.value.trim().length > 3);
  if (question.value) {
    companion.look(Math.min(1, question.value.length / 26) * 1.1 - 1, .9);
    document.querySelector('.snowcap')?.classList.add('is-shaken');
  } else companion.look();
});
document.addEventListener('visibilitychange', updateCarouselTimer);

// Follow the visible editing area as the keyboard and its accessory bars change.
function installMobileEditor() {
  const viewport = window.visualViewport;
  const narrow = window.matchMedia('(max-width:640px), (max-width:900px) and (max-height:500px)');
  function position() {
    const editing = narrow.matches && document.activeElement === question;
    document.body.toggleAttribute('data-mobile-editor', editing);
    if (!editing) return;
    const bottom = viewport ? Math.max(0, innerHeight - viewport.offsetTop - viewport.height) : 0;
    const style = document.body.style;
    style.setProperty('--editor-bottom', bottom + 'px');
    style.setProperty('--editor-gap', bottom ? '8px' : 'max(8px, env(safe-area-inset-bottom))');
    style.setProperty('--editor-text-limit', Math.max(26, Math.min(160, (innerHeight - bottom) * .32)) + 'px');
    style.setProperty('--editor-height', form.offsetHeight + 'px');
    style.setProperty('--editor-top', (viewport?.offsetTop || 0) + 'px');
  }
  // Choosing a model, web search or a suggestion keeps the keyboard where it is.
  form.querySelector('.composer-tools').addEventListener('mousedown', event => { if (narrow.matches && document.activeElement === question) event.preventDefault(); });
  suggestionList.addEventListener('pointerdown', event => {
    if (narrow.matches && document.activeElement === question && event.target.closest('button')) event.preventDefault();
  });
  question.addEventListener('focus', position);
  question.addEventListener('blur', () => requestAnimationFrame(position));
  viewport?.addEventListener('resize', position);
  viewport?.addEventListener('scroll', position);
  window.addEventListener('resize', position);
  if (window.ResizeObserver) new ResizeObserver(position).observe(form);
}
installMobileEditor();

window.addEventListener('resize', interruptSendMotion);
window.visualViewport?.addEventListener('resize', interruptSendMotion);
log.addEventListener('wheel', interruptSendMotion, { passive: true });
log.addEventListener('touchstart', interruptSendMotion, { passive: true });
new ResizeObserver(() => {
  if (main.classList.contains('is-empty')) return;
  requestAnimationFrame(() => {
    const clearance = Math.ceil(composerWrap.getBoundingClientRect().height + 24);
    log.style.setProperty('--composer-clearance', `${clearance}px`);
    reserveTurn();
    if (state.followLatest) scrollBottom();
  });
}).observe(composerWrap);
document.addEventListener('pointerdown', event => {
  if (!event.target.closest('#moreMenu, #moreToggle')) closeMore();
  if (!event.target.closest('#historySidebar, #showHistory')) closeHistory();
});
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  if (!history.hidden) closeHistory({ restore: true });
  else if (!moreMenu.hidden) closeMore({ restore: true });
});
sendButton.addEventListener('click', async () => {
  if (!state.busy || question.value.trim()) return;
  sendButton.disabled = true;
  const task = state.activeTask;
  if (!task?.id) { status(t('taskConfirming'), true); updateSendButton(); return; }
  status(t('taskStopping'));
  try { await taskClient.cancel(task.id); }
  catch { if (state.activeTask?.id === task.id) status(t('taskStopping'), true); }
  finally { updateSendButton(); }
});
form.addEventListener('submit', event => { event.preventDefault(); void submitQuestion(); });
question.addEventListener('keydown', event => {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing && event.keyCode !== 229) { event.preventDefault(); void submitQuestion(); }
});

void init();

async function init() {
  welcome();
  await Promise.all([checkHealth(), loadConversations(), loadQuestionBank()]);
  if (state.conversationId) await loadConversation(state.conversationId);
  updateCarouselTimer();
}

async function checkHealth() {
  const wasAway = !['ready', 'checking'].includes(state.access);
  try {
    const response = await fetch(sitePath('/api/qa/health'));
    const data = await response.json();
    state.webIntentSupported = response.ok && data.webIntentSupported === true;
    state.durableTasksSupported = response.ok && data.durableTasksSupported === true;
    document.querySelector('#runtimeVersion').textContent = data.websiteRelease || 'local-dev';
    if (!state.webIntentSupported) state.webRequested = false;
    updateWebIntentControl();
    state.access = providerAccessState(response.ok, data);
    if (response.ok && !state.durableTasksSupported) state.access = 'incompatible';
    if (state.access === 'noCapacity' && canStillAnswer(await readCatalog(state.conversationId).catch(() => null))) state.access = 'ready';
    const ready = state.access === 'ready';
    const text = ready ? (data.lastRealSuccessAt ? t('verified') : t('ready')) : t(state.access);
    const title = ready ? `原生知识库 Agent 容量 ${data.capacity}；${data.lastRealSuccessAt ? '最近一次真实回答已完成' : '尚无本次运行中的真实回答记录'}` : '';
    setConnection(text, ready, title);
  } catch {
    state.access = 'offline';
    state.durableTasksSupported = false;
    state.webIntentSupported = false;
    state.webRequested = false;
    updateWebIntentControl();
    setConnection(t('offline'), false);
  }
  companion.setAvailable(state.access === 'ready');
  accessNote.textContent = ['ready', 'checking'].includes(state.access) ? '' : t(state.access);
  accessNote.hidden = !accessNote.textContent;
  updateSendButton();
  if (wasAway && state.access === 'ready') void modelPicker.refresh(state.conversationId, true);
  clearTimeout(healthTimer);
  if (state.access !== 'ready' && !pageHidden) healthTimer = window.setTimeout(recheckHealth, 15000);
}

// A page opened while the service is away recovers without a manual reload.
function recheckHealth() {
  clearTimeout(healthTimer);
  if (state.access !== 'ready' && !document.hidden) void checkHealth();
}
document.addEventListener('visibilitychange', recheckHealth);
window.addEventListener('online', recheckHealth);

function setConnection(text, ready, title = '') {
  connection.textContent = text;
  connection.title = title;
  connection.className = `connection ${ready ? 'online' : 'offline'}`;
  menuConnection.textContent = text;
  menuConnection.title = title;
}

async function api(url, options = {}) {
  if ((!options.method || options.method === 'GET') && /\/conversations\//u.test(url)) url += (url.includes('?') ? '&' : '?') + 'presentation=chat_v1';
  const response = await fetch(url, { ...options, headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error('request_failed'), { status: response.status });
  return data;
}

async function loadConversations() {
  const results = await Promise.allSettled([
    api(sitePath('/api/qa/conversations')),
    api(sitePath('/api/qa/archive/conversations')),
  ]);
  historyLoadError = results.some(result => result.status === 'rejected');
  conversationItems = results.flatMap((result, index) => result.status === 'fulfilled'
    ? (result.value.conversations || []).map(item => ({ ...item, archived: index === 1 })) : [])
    .sort((a, b) => (new Date(b.updatedAt || 0).getTime() || 0) - (new Date(a.updatedAt || 0).getTime() || 0));
  renderConversationList();
}

function renderConversationList() {
    list.replaceChildren();
    if (historyLoadError) {
      const error = document.createElement('p'); error.className = 'history-empty';
      error.textContent = ui.locale === 'en' ? 'Some history could not be loaded.' : '部分历史记录加载失败。';
      list.append(error);
    }
    const search = historySearch.value.trim().toLocaleLowerCase();
    const filtered = conversationItems.filter(item => (item.title || '').toLocaleLowerCase().includes(search));
    if (!filtered.length && !historyLoadError) {
      const empty = document.createElement('p');
      empty.className = 'history-empty';
      empty.textContent = search ? t('noMatches') : t('noHistory');
      list.append(empty);
    }
    let group = '';
    for (const item of filtered) {
      const age = Date.now() - (new Date(item.updatedAt || 0).getTime() || 0);
      const next = new Date(item.updatedAt || 0).toDateString() === new Date().toDateString() ? 'today' : age < 7 * 864e5 ? 'week' : 'earlier';
      if (next !== group) {
        group = next;
        const heading = document.createElement('p'); heading.className = 'conversation-group'; heading.textContent = t(group);
        list.append(heading);
      }
      const row = document.createElement('div'); row.className = `conversation-item ${item.conversationId === (archiveConversationId || state.conversationId) ? 'active' : ''}`;
      const open = document.createElement('button'); open.type = 'button'; open.className = 'conversation-open';
      open.textContent = item.title || t('newConversation'); open.title = item.title || t('newConversation');
      if (item.archived) {
        open.classList.add('archive-open');
        const label = document.createElement('small'); label.className = 'archive-label';
        label.textContent = ui.locale === 'en' ? 'Pre-migration record, read-only' : '迁移前记录，只读';
        open.append(document.createElement('br'), label);
      }
      open.addEventListener('click', () => {
        interruptSendMotion();
        if (!state.preparing && !state.queueSubmitting) void loadConversation(item.conversationId, item.archived);
      });
      if (item.archived) { row.append(open); list.append(row); continue; }
      const remove = queueIcon('trash', t('deleteConfirm')); remove.className = 'conversation-delete';
      const icon = remove.firstElementChild;
      const calm = () => { remove.classList.remove('is-confirming'); remove.replaceChildren(icon); };
      remove.addEventListener('blur', calm);
      remove.setAttribute('aria-label', `${t('deleteConfirm')} ${item.title || t('newConversation')}`);
      remove.addEventListener('click', async () => {
        if (state.busy || state.preparing || state.queueSubmitting) return;
        if (!remove.classList.contains('is-confirming')) { remove.classList.add('is-confirming'); remove.textContent = t('confirmDelete'); return; }
        try {
          await api(sitePath(`/api/qa/conversations/${encodeURIComponent(item.conversationId)}`), { method: 'DELETE' });
          if (state.conversationId === item.conversationId) { setConversation(''); welcome(); }
          await loadConversations();
        } catch (error) { status(userError(error), true); closeHistory(); }
      });
      row.append(open, remove); list.append(row);
    }
}

async function loadConversation(id, archived = false) {
  detachTaskView();
  const epoch = state.viewEpoch;
  state.preparing = true;
  updateSendButton();
  try {
    const data = await api(sitePath(`/api/qa/${archived ? 'archive/' : ''}conversations/${encodeURIComponent(id)}`));
    if (epoch !== state.viewEpoch) return;
    setConversation(archived ? '' : data.conversation.conversationId);
    archiveConversationId = archived ? id : '';
    if (archived) { state.queuedJobs = []; renderQueue(); }
    state.legacyMode = !archived && data.legacyMode === true;
    const messages = Array.isArray(data.messages) ? data.messages : [];
    if (messages.length) renderThread(messages, { restoring: true });
    else welcome();
    if (state.legacyMode) status('这段历史可查看。继续提问请新建会话，使用原生知识库 Agent。', true);
    if (archived) status(ui.locale === 'en' ? 'Pre-migration record, read-only' : '迁移前记录，只读', true);
    closeHistory({ restore: true });
    void loadConversations();
    if (!archived && await restoreTaskView(data.messages || [], epoch)) { await syncQueue(false); return; }
    await syncQueue();
  } catch (error) {
    if (epoch !== state.viewEpoch) return;
    if (id === state.conversationId) { setConversation(''); welcome(); }
    status(userError(error), true);
  } finally { if (epoch === state.viewEpoch) { state.preparing = false; updateSendButton(); } }
}

async function openNewConversation(keepSelection = false) {
  if (state.openingConversation) return false;
  state.openingConversation = true;
  updateSendButton();
  try {
    const epoch = state.viewEpoch;
    const data = await api(sitePath('/api/qa/conversations'), { method: 'POST' });
    if (epoch !== state.viewEpoch) return false;
    detachTaskView();
    setConversation(data.conversation.conversationId, keepSelection);
    state.suggestionSelected = false;
    welcome();
    void loadConversations();
    return true;
  } finally {
    state.openingConversation = false;
    updateSendButton();
  }
}

function setConversation(id, keepSelection = false) {
  archiveConversationId = '';
  state.conversationId = id;
  void modelPicker.refresh(id, keepSelection);
  state.legacyMode = false;
  if (id) sessionStorage.setItem(storageKey('qa-native-conversation-id'), id);
  else sessionStorage.removeItem(storageKey('qa-native-conversation-id'));
}

function userError(error) {
  const en = ui.locale === 'en';
  if (error?.status === 422) return en ? 'The request was rejected. Your draft is retained; please check the input.' : '问题未被接收，草稿已保留。请检查输入后重试。';
  if (error?.status === 429) return en ? 'Too many requests. Please try again shortly.' : '当前访问较多，请稍后再试。';
  if (error?.status === 409) return en ? 'The request was rejected due to a conflict. Your draft is retained; check the conversation and request settings.' : '请求因冲突被拒绝，草稿已保留。请检查当前会话和请求设置。';
  if (error?.status === 404) return en ? 'This record is unavailable. Please reopen recent conversations.' : '这条记录暂时无法查看，请重新打开最近对话。';
  return en ? 'The service is temporarily unavailable. Please try again shortly.' : '服务暂时无法完成此操作，请稍后再试。';
}

function status(message, showInThread = false) {
  requestStatus.textContent = message || '';
  if (!showInThread || main.classList.contains('is-empty')) return;
  const thread = log.querySelector('.chat-thread');
  if (!thread) return;
  let notice = thread.querySelector('.chat-notice');
  if (!notice) {
    notice = document.createElement('p');
    notice.className = 'chat-notice';
    thread.append(notice);
  }
  notice.textContent = message;
  state.followLatest = true;
  updateFloatingControls();
  requestAnimationFrame(() => scrollBottom());
}
function busy(value) {
  state.busy = value;
  updateSendButton();
  updateWebIntentControl();
  updateFloatingControls();
}

function updateSendButton() {
  for (const message of log.querySelectorAll('[data-message-actions]')) userMessageActions.get(message)?.refresh();
  for (const section of log.querySelectorAll('.chat-suggestions')) {
    for (const control of section.querySelectorAll('button')) control.disabled = Boolean(question.value.trim()) || state.busy || state.access !== 'ready' || Boolean(archiveConversationId) || state.legacyMode || state.preparing || state.queueSubmitting || Boolean(state.submissionPhase);
  }
  const over = question.value.length - questionLimit;
  composerCount.hidden = over < -200;
  composerCount.classList.toggle('is-over', over > 0);
  composerCount.textContent = over > 0 ? t('tooLong').replace('{count}', String(over)) : `${question.value.length} / ${questionLimit}`;
  const { stopping, disabled, action } = composerControlState({ ...state, busy: state.busy && !hasUnconfirmedSubmission(), draft: question.value });
  const submitting = Boolean(state.submissionPhase || state.queueSubmitting);
  const label = t(state.submissionPhase || (state.queueSubmitting ? 'queueSubmitting' : action));
  sendButton.type = stopping ? 'button' : 'submit';
  sendButton.disabled = state.openingConversation || over > 0 || disabled || (state.recoveryRequired && !state.nextQuestionInNewChat && !hasUnconfirmedSubmission());
  for (const control of retryControls) {
    if (!control.button.isConnected) retryControls.delete(control); else control.refresh();
  }
  sendButton.classList.toggle('is-busy', stopping);
  sendButton.classList.toggle('is-submitting', submitting);
  sendButton.setAttribute('aria-busy', String(submitting));
  form.setAttribute('aria-busy', String(submitting));
  requestStatus.classList.toggle('is-pending', submitting);
  sendButton.setAttribute('aria-label', label);
  sendButton.title = disabled && state.access !== 'ready' ? t(state.access) : label;
}

function queueIcon(symbol, label) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'icon-button';
  button.setAttribute('aria-label', label);
  button.title = label;
  const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  icon.classList.add('icon');
  icon.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', sitePath(`/icons.svg#${symbol}`));
  icon.append(use);
  button.append(icon);
  return button;
}

function renderQueue() {
  queuedTurns.replaceChildren();
  const visible = state.queuedJobs.filter(job => job.id !== state.activeQueuedId || ['queued', 'paused', 'replay'].includes(job.status));
  const pending = pendingQueueProjection?.epoch === state.viewEpoch ? pendingQueueProjection : null;
  let matchedPending = false;
  queuedTurns.hidden = main.classList.contains('is-empty') || (!visible.length && (!pending || pending.state === 'accepted'));
  for (const job of visible) {
    const matches = pending && job.requestId && job.requestId === pending.requestId;
    const row = matches ? pending.node : document.createElement('div');
    if (matches) { row.replaceChildren(); matchedPending = true; pending.state = 'accepted'; row.dataset.sendState = 'accepted'; }
    row.className = 'queued-item';
    const body = document.createElement('div'); body.className = 'queued-body';
    const stateLabel = document.createElement('span'); stateLabel.className = 'queued-state';
    stateLabel.textContent = t(job.status === 'paused' ? 'paused' : ['running', 'replay'].includes(job.status) ? 'starting' : 'queued');
    if (matches) pending.label = stateLabel;
    const text = document.createElement('p'); text.className = 'queued-question'; text.textContent = job.question;
    body.append(stateLabel, text);
    row.append(body);
    if (job.status === 'queued' || job.status === 'paused') {
      const controls = document.createElement('div'); controls.className = 'queued-controls';
      const edit = queueIcon('pencil', t('editQueued'));
      const remove = queueIcon('trash', t('deleteQueued'));
      edit.addEventListener('click', () => {
        const editor = document.createElement('textarea'); editor.className = 'queued-editor';
        editor.maxLength = 2000; editor.value = job.question; editor.setAttribute('aria-label', t('editQueued'));
        text.replaceWith(editor);
        edit.replaceWith(queueIcon('check', t('saveQueued')));
        const save = controls.firstElementChild;
        const cancel = queueIcon('x', t('cancelEdit'));
        controls.insertBefore(cancel, remove);
        save.addEventListener('click', async () => {
          const questionText = editor.value.trim();
          if (!questionText) { editor.focus(); return; }
          save.disabled = true;
          try {
            await api(sitePath(`/api/qa/queue/${encodeURIComponent(job.id)}`), {
              method: 'PATCH', body: JSON.stringify({ question: questionText, ...(job.sourceIntent === 'web' ? { sourceIntent: 'web' } : {}) }),
            });
            await syncQueue(false);
          } catch (error) { save.disabled = false; status(userError(error), true); }
        });
        cancel.addEventListener('click', renderQueue);
        editor.focus();
      });
      remove.addEventListener('click', async () => {
        remove.disabled = true;
        try {
          await api(sitePath(`/api/qa/queue/${encodeURIComponent(job.id)}`), { method: 'DELETE' });
          taskStore.forget(job.requestId || job.id);
          await syncQueue(false);
        }
        catch (error) { remove.disabled = false; status(userError(error), true); }
      });
      controls.append(edit, remove); row.append(controls);
    }
    queuedTurns.append(row);
  }
  if (pending && !matchedPending && pending.state !== 'accepted') queuedTurns.append(pending.node);
}

async function syncQueue(autoConsume = true) {
  clearTimeout(state.queueTimer);
  const epoch = state.viewEpoch;
  const conversationId = state.conversationId;
  if (!conversationId) { state.queuedJobs = []; renderQueue(); return false; }
  try {
    const data = await api(sitePath(`/api/qa/queue?conversationId=${encodeURIComponent(conversationId)}`));
    if (epoch !== state.viewEpoch) return false;
    const fresh = Array.isArray(data.queue) ? data.queue : [];
    for (const job of fresh) if (job.requestId) taskStore.remember({ conversationId, requestId: job.requestId,
      jobId: job.id, queue: true, ...(job.taskId ? { id: job.taskId } : {}) });
    const previous = state.queuedJobs;
    state.queuedJobs = fresh;
    const next = state.queuedJobs.find(job => ['running', 'queued', 'replay'].includes(job.status));
    if (autoConsume && state.durableTasksSupported && !state.controller) {
      const tasks = await taskClient.list(conversationId);
      if (epoch !== state.viewEpoch || state.controller) return false;
      let task = tasks.find(item => !state.completedTasks.has(item.id) &&
        (!isTerminalTask(item) || taskStore.list().some(record => record.id === item.id)));
      // A queued task may have finished and vanished from /queue before this poll.
      if (!task) {
        for (const record of taskStore.list().filter(row => row.conversationId === conversationId && row.queue && row.requestId)) {
          if (fresh.some(job => job.requestId === record.requestId)) continue;
          try { task = await taskClient.lookup(record); }
          catch (error) {
            if (epoch === state.viewEpoch && pendingQueueProjection?.requestId === record.requestId
              && ['submission_rejected', 'submission_cancelled'].includes(error.code)) {
              interruptSendMotion();
              pendingQueueProjection.state = 'failed';
              setProjectionLabel(pendingQueueProjection, 'failed');
            }
            throw error;
          }
          if (epoch !== state.viewEpoch || state.controller) return false;
          if (task && !state.completedTasks.has(task.id)) {
            task.question ||= previous.find(job => job.id === record.jobId)?.question;
            break;
          }
          if (task) taskStore.forget(record.requestId);
          task = null;
        }
      }
      if (task) {
        const job = fresh.find(item => item.taskId === task.id || ((task.requestId || task.clientRequestId) && item.requestId === (task.requestId || task.clientRequestId)));
        const record = taskStore.list().find(row => row.id === task.id || (job && row.jobId === job.id));
        void streamAnswer({ ...task, question: task.question || job?.question,
          requestId: task.requestId || task.clientRequestId || record?.requestId }, job);
        renderQueue();
        return true;
      }
      if (next?.taskId && !state.completedTasks.has(next.taskId)) {
        void streamAnswer({ id: next.taskId, conversationId, status: next.status, question: next.question, requestId: next.requestId }, next);
        return true;
      }
    }
    if (next && !state.controller && state.durableTasksSupported) state.queueTimer = window.setTimeout(() => void syncQueue(), 1500);
    renderQueue();
    return Boolean(next);
  } catch (error) {
    if (epoch === state.viewEpoch) {
      renderQueue();
      if (['submission_rejected', 'submission_cancelled'].includes(error.code)) {
        status(error.code === 'submission_rejected' ? userError(error) : t('taskCancelled'));
        return false;
      }
      status(t('taskReconnecting'));
      if (state.durableTasksSupported) state.queueTimer = window.setTimeout(() => void syncQueue(), 3000);
    }
    return false;
  }
}

function hasUnconfirmedSubmission() {
  return taskStore.list().some(row => row.conversationId === state.conversationId && !row.id && !row.jobId);
}

async function submitQuestion() {
  const text = question.value.trim();
  if (!text || question.value.length > questionLimit || state.openingConversation || state.preparing || state.queueSubmitting) return;
  if (state.access !== 'ready') { status(t(state.access), true); return; }
  if (state.nextQuestionInNewChat || hasUnconfirmedSubmission()) {
    try {
      if (!await openNewConversation(true)) return;
    } catch (error) {
      status(userError(error), true);
      return;
    }
    if (question.value.trim() === text) await ask(text, { animate: true });
    return;
  }
  if (!state.busy && taskStore.list().some(row => row.conversationId === state.conversationId && row.id)) {
    await loadConversation(state.conversationId);
    return;
  }
  if (pendingQueueProjection?.state === 'failed') {
    pendingQueueProjection.node.remove(); pendingQueueProjection = null; renderQueue();
  }
  if (state.busy) { await enqueueQuestion(text); return; }
  if (state.queuedJobs.some(job => job.status === 'paused')) { status(ui.locale === 'en' ? 'Remove the paused queued question before continuing.' : '请先删除上一轮未完成的待发问题，再继续提问。', true); return; }
  if (state.recoveryRequired || !state.durableTasksSupported || state.legacyMode || archiveConversationId) { await ask(text); return; }
  await ask(text, { animate: true });
}

async function enqueueQuestion(text) {
  const modelSelection = modelPicker.capture(); if (modelSelection === null) return;
  if (!state.conversationId) { status('正在准备会话，请稍后再发送。', true); return; }
  const epoch = state.viewEpoch;
  const conversationId = state.conversationId;
  const webRequested = state.webRequested;
  const requestId = crypto.randomUUID();
  const projection = beginSendProjection(text, { queue: true, requestId });
  state.queueSubmitting = true;
  updateSendButton();
  status(t('queueSubmitting'));
  try {
    const data = await taskClient.submit({ question: text, conversationId,
      requestId, ...(modelSelection ? { modelSelection } : {}), ...(webRequested ? { sourceIntent: 'web' } : {}) }, { queue: true });
    if (epoch !== state.viewEpoch) return;
    projection.state = 'accepted';
    if (question.value.trim() === text) { question.value = ''; resizeQuestion(); }
    activeSendMotion?.releaseSource();
    state.webRequested = false;
    updateWebIntentControl();
    if (data.job) state.queuedJobs = [...state.queuedJobs.filter(job => job.id !== data.job.id), data.job];
    renderQueue();
    status(t('queueAdded'));
  } catch (error) {
    if (epoch !== state.viewEpoch) return;
    projection.state = error.code === 'submission_unknown' ? 'confirming' : 'failed';
    setProjectionLabel(projection, projection.state);
    if (projection.state === 'failed') { interruptSendMotion(); projection.node.remove(); if (pendingQueueProjection === projection) pendingQueueProjection = null; renderQueue(); }
    status(error.code === 'submission_unknown' ? t('taskConfirming') : userError(error), true);
  }
  finally { if (epoch === state.viewEpoch) { state.queueSubmitting = false; updateSendButton(); } }
}

function interruptSendMotion() {
  activeSendMotion?.cancel();
  activeSendMotion = null;
}

function setProjectionLabel(projection, phase) {
  if (!projection?.label) return;
  const en = ui.locale === 'en';
  projection.label.textContent = phase === 'accepted' ? ''
    : phase === 'failed' ? (en ? 'Not sent · draft retained' : '未发送 · 草稿已保留')
      : phase === 'confirming' ? (en ? 'Confirming…' : '正在确认…')
        : projection.queue ? t('queueSubmitting') : t('sendingQuestion');
  projection.label.hidden = phase === 'accepted';
  projection.node.dataset.sendState = phase;
  const action = userMessageActions.get(projection.node);
  if (action?.button) action.button.hidden = phase !== 'accepted';
}

function beginSendProjection(text, { queue = false, requestId = '' } = {}) {
  const sourceRect = question.getBoundingClientRect();
  clearSuggestionMotion();
  interruptSendMotion();
  let node, label, thread, before;
  if (queue) {
    node = document.createElement('div'); node.className = 'queued-item';
    const body = document.createElement('div'); body.className = 'queued-body';
    label = document.createElement('span'); label.className = 'queued-state';
    const content = document.createElement('p'); content.className = 'queued-question'; content.textContent = text;
    body.append(label, content); node.append(body);
    queuedTurns.hidden = false; queuedTurns.append(node);
  } else {
    const existing = log.querySelector('.chat-thread');
    before = existing?.getBoundingClientRect().top;
    thread = currentThread();
    node = [...thread.querySelectorAll('.message.user[data-send-state="failed"]')]
      .find(item => item.querySelector('.message-content')?.textContent === text);
    if (node) label = node.querySelector('.send-delivery-status');
    else {
      node = createMessage('user', text);
      label = document.createElement('span'); label.className = 'send-delivery-status'; label.setAttribute('role', 'status');
      node.append(label); thread.append(node);
    }
    state.followLatest = true;
    reserveTurn(node);
    scrollBottom();
  }
  const projection = { node, label, text, queue, requestId, epoch: state.viewEpoch, state: 'pending' };
  if (queue) pendingQueueProjection = projection;
  setProjectionLabel(projection, 'pending');
  activeSendMotion = playSendMotion({ source: question, sourceRect, target: node, text, holdSource: true });
  if (Number.isFinite(before) && !reducedMotion()) {
    const shift = Math.min(innerHeight * .7, before - thread.getBoundingClientRect().top);
    if (shift > 1) thread.animate?.([{ transform: `translateY(${shift}px)` }, { transform: 'none' }], { duration: 560, easing: spring });
  }
  return projection;
}

// Reserve one screen for the newest turn: its question rests near the top and
// the answer grows into stable space instead of pushing the page on every line.
function reserveTurn(node) {
  const thread = log.querySelector('.chat-thread');
  if (!thread) return;
  if (node) thread.turn = node;
  if (!thread.turn?.isConnected) return;
  const style = window.getComputedStyle(log);
  const visible = log.clientHeight - (parseFloat(style.paddingTop) || 0) - (parseFloat(style.paddingBottom) || 0);
  if (visible > 0) thread.style.minHeight = `${Math.max(0, thread.turn.offsetTop - thread.offsetTop + visible - 4)}px`;
}

function updateFloatingControls() {
  const empty = main.classList.contains('is-empty');
  latestControl.refresh();
  jumpLatest.title = t('jumpLatest');
  jumpLatest.setAttribute('aria-label', t('jumpLatest'));
  composerFloatActions.hidden = empty;
}

function holdWelcomeAnchor() {
  if (!main.classList.contains('is-empty') || welcomeAnchorHeld || phone.matches) return;
  const margin = parseFloat(window.getComputedStyle(log).marginTop);
  if (!Number.isFinite(margin)) return;
  log.style.marginTop = `${margin}px`;
  main.classList.add('is-welcome-anchored');
  welcomeAnchorHeld = true;
}

function releaseWelcomeAnchor() {
  if (!welcomeAnchorHeld) return;
  log.style.removeProperty('margin-top');
  main.classList.remove('is-welcome-anchored');
  welcomeAnchorHeld = false;
}

function resizeQuestion({ animate = false, duration = 340, captureTarget = false } = {}) {
  const shouldAnimate = animate && !reducedMotion() && typeof form.animate === 'function';
  const before = shouldAnimate ? form.getBoundingClientRect().height : 0;
  if (composerResizeMotion) {
    const previous = composerResizeMotion;
    composerResizeMotion = null;
    previous.cancel();
  }
  resizeComposer(form, question);
  const after = shouldAnimate ? form.getBoundingClientRect().height : before;
  // Capture the settled position before the height animation moves the input.
  const target = captureTarget ? question.getBoundingClientRect() : null;
  if (!shouldAnimate || Math.abs(after - before) < 1) {
    if (!question.value.trim() && !state.composing) releaseWelcomeAnchor();
    return target;
  }
  const motion = form.animate([{ height: `${before}px` }, { height: `${after}px` }], {
    duration, easing: spring,
  });
  composerResizeMotion = motion;
  motion.onfinish = () => {
    if (composerResizeMotion !== motion) return;
    composerResizeMotion = null;
    if (!question.value.trim() && !state.composing) releaseWelcomeAnchor();
  };
  motion.oncancel = () => { if (composerResizeMotion === motion) composerResizeMotion = null; };
  return target;
}

function updateWebIntentControl() {
  companion.setState(state.webRequested ? 'searching' : 'idle');
  webSearchButton.hidden = !state.webIntentSupported;
  webSearchButton.setAttribute('aria-pressed', String(state.webRequested));
  webSearchButton.classList.toggle('is-active', state.webRequested);
  webSearchButton.title = t('webRequested');
  webSearchButton.setAttribute('aria-label', t('webRequested'));
  webIntentLabel.hidden = !state.webRequested;
  form.classList.toggle('is-web-armed', state.webRequested && !state.busy);
  form.classList.toggle('is-web-searching', state.activeWebRequest && state.webRequestState === 'searching');
  form.classList.toggle('is-web-verified', state.webRequestState === 'verified');
  form.classList.toggle('is-web-missing', state.webRequestState === 'missing');
  composerSparks.setActive(state.webRequested || (state.activeWebRequest && state.webRequestState === 'searching'));
}


function setWebRequestState(value) {
  if (webStateTimer) clearTimeout(webStateTimer);
  webStateTimer = 0;
  state.webRequestState = value;
  updateWebIntentControl();
  if (!['verified', 'missing'].includes(value)) return;
  webStateTimer = setTimeout(() => {
    webStateTimer = 0;
    state.webRequestState = 'idle';
    updateWebIntentControl();
  }, 2400);
}

async function loadQuestionBank() {
  try {
    const response = await fetch(sitePath('/questions.json'));
    if (!response.ok) throw new Error('question_bank_unavailable');
    const items = await response.json();
    if (!Array.isArray(items) || items.length !== 50) throw new Error('question_bank_invalid');
    state.questionBank = items;
    state.questionRotation = createQuestionRotation(items);
    state.currentSuggestions = null;
    renderSuggestions(true);
  } catch {
    suggestionStrip.hidden = true;
  }
}

function renderSuggestions(advance = false) {
  if (!suggestionList || !state.questionRotation) return;
  const items = advance || !state.currentSuggestions
    ? state.questionRotation.next(3, { preferDistinctCategories: true })
    : state.currentSuggestions;
  state.currentSuggestions = items;
  suggestionList.replaceChildren();
  for (const item of items) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'suggestion-question';
    button.dataset.questionId = item.id;
    button.dataset.question = ui.locale === 'en' ? item.en : item.zh;
    button.dataset.topic = item.category || '';
    const topic = document.createElement('span'); topic.className = 'suggestion-topic'; topic.textContent = t('topics')[item.category] || '3DGS';
    const text = document.createElement('span'); text.className = 'suggestion-text'; text.textContent = button.dataset.question;
    button.append(topic, text);
    suggestionList.append(button);
    if (advance && !reducedMotion()) button.animate?.([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }],
      { duration: 460, delay: items.indexOf(item) * 60, easing: spring, fill: 'backwards' });
  }
  updateSuggestionVisibility();
  suggestionStrip.hidden = !main.classList.contains('is-empty');
  if (advance) updateCarouselTimer();
}

function updateSuggestionVisibility() {
  const hidden = state.suggestionSelected || Boolean(question.value.trim());
  suggestionStrip.classList.toggle('has-draft', hidden);
  suggestionStrip.classList.toggle('is-selected', state.suggestionSelected);
  for (const button of suggestionList.querySelectorAll('button')) button.tabIndex = hidden ? -1 : 0;
}

function rotateSuggestions() {
  if (!state.questionRotation || !main.classList.contains('is-empty')) return;
  renderSuggestions(true);
  updateCarouselTimer();
}

function updateCarouselTimer() {
  if (state.carouselTimer) clearTimeout(state.carouselTimer);
  state.carouselTimer = 0;
  const paused = !state.questionRotation || !main.classList.contains('is-empty')
    || state.suggestionSelected || state.composing
    || state.carouselHover || state.carouselFocus || document.hidden
    || document.activeElement === question || question.value.trim()
    || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (paused) return;
  state.carouselTimer = setTimeout(() => {
    state.carouselTimer = 0;
    rotateSuggestions();
  }, 20000);
}

function clearSuggestionMotion() {
  const textMotion = suggestionTextMotion;
  suggestionTextMotion = null;
  textMotion?.cancel();
  const landingMotion = suggestionLandingMotion;
  suggestionLandingMotion = null;
  landingMotion?.cancel();
  suggestionFlight?.remove();
  suggestionFlight = null;
}

function interruptSuggestionMotion() {
  if (suggestionFlight || suggestionTextMotion || suggestionLandingMotion) clearSuggestionMotion();
}

function reducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function animateContentIn(element, { distance = 8, duration = 240 } = {}) {
  if (!element || typeof element.animate !== 'function') return;
  if (reducedMotion()) {
    element.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 120, easing: 'linear' });
    return;
  }
  element.animate([
    { opacity: 0, transform: `translateY(${distance}px)` },
    { opacity: 1, transform: 'translateY(0)' },
  ], { duration, easing: 'cubic-bezier(.2, .8, .2, 1)' });
}

function fadeContentIn(element, duration = 180) {
  if (!element || typeof element.animate !== 'function') return;
  element.animate([{ opacity: 0 }, { opacity: 1 }], {
    duration: reducedMotion() ? 100 : duration,
    easing: 'ease-out',
  });
}

function createAnswerLifecycle(message, live = false) {
  const lifecycle = document.createElement('div');
  lifecycle.className = 'answer-lifecycle';
  if (live) {
    lifecycle.companion = createCompanion(document, { plain: true, reduced: reducedMotion });
    lifecycle.append(lifecycle.companion.element);
  }
  const label = document.createElement('span');
  label.className = 'answer-lifecycle-label';
  label.setAttribute('role', 'status');
  const details = document.createElement('span');
  details.className = 'answer-lifecycle-details';
  lifecycle.append(label);
  if (live) lifecycle.trail = createAnswerTrail(lifecycle, { locale: ui.locale, reduced: reducedMotion });
  lifecycle.append(details);
  message.querySelector('.message-content')?.before(lifecycle);
  // Let the question land first; the status then appears in clear space.
  if (live && activeSendMotion && !reducedMotion()) lifecycle.animate?.([{ opacity: 0 }, { opacity: 1 }], { delay: 420, duration: 260, easing: 'ease-out', fill: 'backwards' });
  return lifecycle;
}

function renderAnswerLifecycle(lifecycle, timing) {
  if (!lifecycle) return;
  const view = lifecycleView({ ...timing, locale: ui.locale });
  lifecycle.dataset.status = view.status;
  const label = lifecycle.querySelector('.answer-lifecycle-label');
  const details = lifecycle.querySelector('.answer-lifecycle-details');
  lifecycle.companion?.setState(view.status);
  lifecycle.classList.toggle('is-slow', !view.settled && (timing.elapsedMs >= 8000 || (view.status === 'queued' && timing.queueWaitMs >= 3000)));
  const text = timing.held && !view.settled ? t('taskHeld') : view.label;
  if (label.textContent !== text) {
    const first = !label.textContent;
    label.textContent = text;
    if (!first && !view.settled && !reducedMotion()) label.animate?.([{ opacity: 0, transform: 'translateY(7px)' }, { opacity: 1, transform: 'none' }], { duration: 340, easing: spring });
  }
  if (details.textContent !== view.details) details.textContent = view.details;
  lifecycle.classList.toggle('is-settled', view.settled);
  if (view.settled) { lifecycle.trail?.remove(); lifecycle.trail = null; }
}

function startAnswerLifecycle(lifecycle, timing) {
  renderAnswerLifecycle(lifecycle, elapsedLifecycleTiming(timing));
  return setInterval(() => {
    renderAnswerLifecycle(lifecycle, elapsedLifecycleTiming(timing));
  }, 1000);
}

function settleAnswerLifecycle(lifecycle, ticker, timing, outcome) {
  if (ticker) clearInterval(ticker);
  if (!lifecycle) return;
  renderAnswerLifecycle(lifecycle, {
    ...elapsedLifecycleTiming(timing),
    outcome,
  });
}

function animateSuggestionSelection(text, source, style, target) {
  if (reducedMotion() || typeof question.animate !== 'function') return;
  target ||= question.getBoundingClientRect();
  const targetStyle = window.getComputedStyle(question);
  const flight = document.createElement('span');
  flight.className = 'suggestion-flight';
  flight.textContent = text;
  flight.style.left = `${source.left}px`;
  flight.style.top = `${source.top}px`;
  flight.style.width = `${source.width}px`;
  flight.style.font = style.font;
  flight.style.lineHeight = style.lineHeight;
  flight.style.color = style.color;
  document.body.append(flight);
  suggestionFlight = flight;
  const finish = () => {
    if (suggestionFlight === flight) suggestionFlight = null;
    flight.remove();
  };
  const destination = `translate(${target.left - source.left}px, ${target.top - source.top}px)`;
  const destinationText = { fontSize: targetStyle.fontSize, lineHeight: targetStyle.lineHeight, width: `${target.width}px` };
  const motion = flight.animate([
    { transform: 'translate(0, 0)', fontSize: style.fontSize, lineHeight: style.lineHeight,
      width: `${source.width}px`, opacity: 1, offset: 0, easing: 'cubic-bezier(.33, 1, .68, 1)' },
    { transform: destination, ...destinationText, opacity: .8, offset: .84 },
    { transform: destination, ...destinationText, opacity: 0, offset: 1 },
  ], { duration: suggestionMotion.flight, easing: 'linear' });
  motion.onfinish = finish;
  motion.oncancel = finish;
  const textMotion = question.animate([
    { opacity: 0, offset: 0 }, { opacity: 0, offset: .72 }, { opacity: 1, offset: 1 },
  ], { duration: suggestionMotion.flight, easing: 'linear' });
  suggestionTextMotion = textMotion;
  textMotion.onfinish = () => { if (suggestionTextMotion === textMotion) suggestionTextMotion = null; };
  textMotion.oncancel = () => { if (suggestionTextMotion === textMotion) suggestionTextMotion = null; };
  // Let the moving text finish its crossfade before the input responds to the landing.
  const landingMotion = form.animate([
    { transform: 'translateY(0) scale(1)', offset: 0 },
    { transform: 'translateY(-2px) scaleX(1.004) scaleY(.982)', offset: .24 },
    { transform: 'translateY(.6px) scaleX(.998) scaleY(1.006)', offset: .6 },
    { transform: 'translateY(0) scale(1)', offset: 1 },
  ], { delay: suggestionMotion.flight, duration: suggestionMotion.settle, easing: 'ease-out' });
  suggestionLandingMotion = landingMotion;
  landingMotion.onfinish = () => { if (suggestionLandingMotion === landingMotion) suggestionLandingMotion = null; };
  landingMotion.oncancel = () => { if (suggestionLandingMotion === landingMotion) suggestionLandingMotion = null; };
}

function captureComposerPosition() {
  const position = form.getBoundingClientRect();
  for (const animation of form.getAnimations()) animation.cancel();
  return position;
}

function animateComposerPosition(previous, content) {
  if (!previous) { animateContentIn(content, { distance: 10, duration: 260 }); return; }
  if (reducedMotion()) { fadeContentIn(content); return; }
  const next = form.getBoundingClientRect();
  const x = previous.left - next.left;
  const y = previous.top - next.top;
  if (Math.abs(x) > 1 || Math.abs(y) > 1) {
    form.animate([
      { transform: `translate(${x}px, ${y}px)` },
      { transform: 'translate(0, 0)' },
    ], { duration: 620, easing: spring });
  }
  fadeContentIn(content, 220);
}

function clearWelcomeExit() {
  exitingWelcome?.getAnimations().forEach(animation => animation.cancel());
  exitingWelcome?.remove();
  exitingWelcome = null;
}

function fadeWelcomeOut() {
  const current = log.querySelector('.welcome');
  if (!current || reducedMotion()) return;
  const bounds = current.getBoundingClientRect();
  const copy = current.cloneNode(true);
  copy.setAttribute('aria-hidden', 'true');
  copy.style.position = 'fixed';
  copy.style.left = `${bounds.left}px`;
  copy.style.top = `${bounds.top}px`;
  copy.style.width = `${bounds.width}px`;
  copy.style.height = `${bounds.height}px`;
  copy.style.margin = '0';
  copy.style.pointerEvents = 'none';
  copy.style.zIndex = '5';
  document.body.append(copy);
  exitingWelcome = copy;
  const motion = copy.animate([
    { opacity: 1, transform: 'translateY(0)' },
    { opacity: 0, transform: 'translateY(-12px)' },
  ], { duration: 200, easing: 'cubic-bezier(.2, .8, .2, 1)', fill: 'forwards' });
  const finish = () => {
    if (exitingWelcome === copy) exitingWelcome = null;
    copy.remove();
  };
  motion.onfinish = finish;
  motion.oncancel = finish;
}

function nextGreeting() {
  const key = storageKey('qa-ui-greetings');
  let recent = [];
  try { recent = JSON.parse(localStorage.getItem(key)) || []; } catch { /* A fresh list is fine. */ }
  const line = greeting(new Date(), ui.locale, Math.random, recent);
  try { localStorage.setItem(key, JSON.stringify([...recent, line].slice(-6))); } catch { /* Repeats are harmless. */ }
  return line;
}

// On a phone the planet greets from the middle of the page; elsewhere it sits on the composer.
function seatCompanion() {
  const welcome = log.querySelector('.welcome');
  if (!welcome) return;
  if (phone.matches) welcome.prepend(companionPerch); else form.before(companionPerch);
  letItSnow();
}
phone.addEventListener?.('change', seatCompanion);

// A light snowfall in winter; a small drift builds on the composer until typing shakes it off.
function letItSnow() {
  const host = phone.matches ? log.querySelector('.welcome') : document.querySelector('#composerExpanded');
  document.querySelectorAll('.snowfall, .snowcap').forEach(node => node.remove());
  if (occasion().season !== 'winter' || reducedMotion()) return;
  const fall = document.createElement('div'); fall.className = 'snowfall';
  for (let index = 0; index < 16; index += 1) {
    const flake = document.createElement('i');
    for (const [name, value] of [['x', `${4 + Math.random() * 92}%`], ['size', `${3 + Math.random() * 4}px`], ['fall', `${9 + Math.random() * 8}s`],
      ['wait', `${-Math.random() * 16}s`], ['drift', `${Math.random() * 50 - 25}px`]]) flake.style.setProperty(`--${name}`, value);
    fall.append(flake);
  }
  const cap = document.createElement('div'); cap.className = 'snowcap';
  cap.innerHTML = '<svg viewBox="0 0 132 12"><path d="M0 12c10-1 13-5 23-6s13-5 25-5 15 2 25 2 14 4 23 4 20 4 36 5z"/><path d="M8 12c8-2 11-4 18-4.500s13-4 23-4 15 2 23 2 14 3.500 22 3.500 15 2 24 3z"/></svg>';
  for (const node of [fall, cap]) node.setAttribute('aria-hidden', 'true');
  host.prepend(fall);
  if (!phone.matches) host.prepend(cap);
}

function welcome() {
  const previous = main.classList.contains('is-empty') ? null : captureComposerPosition();
  clearWelcomeExit();
  clearSuggestionMotion();
  releaseWelcomeAnchor();
  messageShapes.reset();
  log.replaceChildren();
  main.classList.add('is-empty');
  updateQuestionPlaceholder();
  status('');
  state.queuedJobs = [];
  state.activeQueuedId = '';
  renderQueue();
  resizeQuestion();
  state.followLatest = true;
  updateFloatingControls();
  suggestionStrip.hidden = false;
  const welcome = document.createElement('section'); welcome.className = 'welcome';
  const title = document.createElement('h2'); title.textContent = nextGreeting();
  const intro = document.createElement('p'); intro.textContent = subtitle(ui.locale);
  welcome.append(title, intro); log.append(welcome);
  seatCompanion();
  companion.look();
  animateComposerPosition(previous, welcome);
  renderSuggestions();
  updateCarouselTimer();
}

function renderThread(messages, { restoring = false } = {}) {
  const fromWelcome = main.classList.contains('is-empty');
  const previous = fromWelcome && !restoring ? captureComposerPosition() : null;
  clearWelcomeExit();
  if (fromWelcome && !restoring) fadeWelcomeOut();
  if (restoring) for (const animation of form.getAnimations()) animation.cancel();
  clearSuggestionMotion();
  releaseWelcomeAnchor();
  messageShapes.reset();
  log.replaceChildren();
  main.classList.remove('is-empty');
  updateQuestionPlaceholder();
  resizeQuestion();
  state.followLatest = true;
  updateFloatingControls();
  suggestionStrip.hidden = true;
  const thread = document.createElement('div'); thread.className = 'chat-thread';
  let pairedQuestion = '', pairedUser = null;
  for (const message of messages) {
    if (message.role === 'user') pairedQuestion = message.content || '';
    const element = createMessage(message.role, message.content, message.sources || [], message.sourceCount, message, true);
    thread.append(element);
    if (message.role === 'user') pairedUser = element;
    if (message.role === 'assistant') {
      if (message.taskId && pairedQuestion) attachAnswerRetry(element,
        { id: message.taskId, conversationId: state.conversationId, question: pairedQuestion, modelSelection: message.modelSelection },
        message.complete === false || message.interrupted === true ? 'retry' : 'again', pairedUser);
      pairedQuestion = ''; pairedUser = null;
    }
  }
  log.append(thread); scrollBottom();
  if (!restoring) animateComposerPosition(previous, thread);
  updateCarouselTimer();
  return thread;
}

function currentThread() {
  let thread = log.querySelector('.chat-thread');
  if (!thread) thread = renderThread([]);
  return thread;
}

function createMessage(role, text, sources = [], sourceCount, evidence = {}, historic = false) {
  const outer = document.createElement('article'); outer.className = `message ${role === 'user' ? 'user' : 'assistant'}`;
  const content = document.createElement('div'); content.className = 'message-content';
  if (role === 'user') content.textContent = text || '';
  else {
    renderAnswer(content, text ?? '', sources, true, { ...evidence, partial: evidence.complete === false || evidence.interrupted === true });
  }
  outer.append(content);
  if (role === 'user') {
    messageShapes.observe(content);
    userMessageActions.set(outer, window.ChatControls.messageActions({ message: outer, target: content, getText: () => text || '', locale: () => ui.locale, onEdit: () => setDraft(text || '') }));
  }
  if (role !== 'user') {
    if (historic) {
      renderAnswerLifecycle(createAnswerLifecycle(outer), {
        elapsedMs: evidence.timing?.elapsed_ms, queueWaitMs: evidence.timing?.queue_wait_ms,
        outcome: Number.isFinite(evidence.timing?.elapsed_ms) ? 'done' : 'history',
      });
    }
    if (historic) globalThis.ChatModelPicker.renderSelection(outer, evidence.modelSelection, ui.locale);
    if (historic) createAnswerProcess(outer, { locale: ui.locale, history: evidence.process, facts: evidence });
    if (historic) globalThis.ChatPresentation?.renderSuggestions(outer, evidence.suggestions, question, state.busy || Boolean(archiveConversationId) || state.legacyMode);
    setSourceCount(outer, sourceCount ?? evidence.source_count ?? sources.length);
    setEvidenceStatus(outer, inspectSourceEvidence(evidence, false, sourceCount ?? sources.length));
    const copy = { text: text || '', sources };
    copy.control = createAnswerCopy(outer, {
      getLabel: t,
      getMarkdown: () => globalThis.ImaAnswerMarkdown?.answerMarkdownForCopy(copy.text, { sourceIndexes: sourceIndexes(copy.sources) }) ?? copy.text,
    });
    answerCopies.set(outer, copy);
    copy.control.setReady(historic && Boolean(copy.text.trim()), { partial: evidence.complete === false || evidence.interrupted === true });
  }
  return outer;
}

function attachAnswerRetry(message, task, mode, userMessage) {
  if ((!task?.id && !(mode === 'recover' && task?.requestId)) || !task.conversationId || message.querySelector('.answer-retry') || archiveConversationId) return;
  const tools = message.querySelector('.answer-tools');
  if (!tools) return;
  tools.hidden = false;
  const control = window.ChatControls.retry({ host: tools,
    label: phase => ui.locale === 'en'
      ? phase === 'pending' ? 'Checking…' : phase === 'sent' ? 'Opened' : mode === 'recover' ? 'Reconnect' : mode === 'again' ? 'Ask again' : 'Retry'
      : phase === 'pending' ? '正在检查…' : phase === 'sent' ? '已处理' : mode === 'recover' ? '恢复连接' : mode === 'again' ? '再问一次' : '重试',
    disabled: () => !message.isConnected || task.conversationId !== state.conversationId
      || state.busy || state.preparing || state.queueSubmitting || state.legacyMode || (mode !== 'recover' && state.recoveryRequired),
    run: async () => {
      const attemptEpoch = state.viewEpoch;
      if (mode === 'recover') { await loadConversation(task.conversationId); return true; }
      const snapshot = await taskClient.read(task.id);
      const confirmed = snapshot.task;
      if (attemptEpoch !== state.viewEpoch || !message.isConnected) return false;
      if (confirmed?.id !== task.id || confirmed.conversationId !== state.conversationId) throw new Error('retry_unavailable');
      if (!['succeeded', 'failed', 'cancelled'].includes(confirmed.status)) {
        await loadConversation(task.conversationId); return true;
      }
      if (state.queuedJobs.some(job => job.status === 'paused')) {
        return ui.locale === 'en' ? status('Handle the paused queued question first.', true) : status('请先处理已暂停的待发问题，再重试。', true);
      }
      return ask(confirmed.question || task.question || '', { preserveDraft: true, sourceIntent: confirmed.sourceIntent || 'knowledge', modelSelection: confirmed.modelSelection || task.modelSelection });
    },
    onError: () => ui.locale === 'en' ? 'Could not confirm the task. No question was sent.' : '暂时无法核对原任务，没有重新发送。请稍后再试。',
  });
  retryControls.add(control);
  userMessageActions.get(userMessage)?.setAction(control, mode === 'recover' ? 'recover' : 'retry');
}

function setSourceCount(message, value) {
  for (const node of globalThis.ChatPresentation?.renderSources(message, value) || []) appendAnswerMeta(message, node);
}

function setEvidenceStatus(message, evidence, requestedWeb = false) {
  message.querySelector('.evidence-status')?.remove();
  const labels = {
    unverified: t('evidenceUnverified'),
    requested_web_missing: t('webNoEvidence'),
    requested_web_found: t('webEvidence').replace('{count}', String(evidence.count)),
    web_present: t('webSources').replace('{count}', String(evidence.count)),
    none: '',
  };
  const text = labels[evidence?.kind] ?? (requestedWeb ? t('evidenceUnverified') : '');
  if (!text) return;
  const note = document.createElement('div');
  note.className = `evidence-status${evidence?.verified ? ' verified' : ''}`;
  note.textContent = text;
  appendAnswerMeta(message, note);
}

function appendAnswerMeta(message, node) {
  const tools = message.querySelector('.answer-tools');
  if (tools) tools.before(node);
  else message.append(node);
}

function sourceIndexes(sources) {
  return sources.map((source, index) => Number.isInteger(Number(source?.index)) && Number(source.index) > 0 ? Number(source.index) : index + 1);
}

function renderAnswer(element, text, sources = [], answerComplete = true, presentation = {}) {
  const copy = answerCopies.get(element.parentElement);
  if (copy) { copy.text = text; copy.sources = sources; }
  try {
    if (!globalThis.ImaAnswerMarkdown?.updateAnswerElement) throw new Error('answer_renderer_unavailable');
    globalThis.ImaAnswerMarkdown.updateAnswerElement(element, text, {
      answerComplete, hideCitations: true, sourceIndexes: sourceIndexes(sources),
      ...(globalThis.ChatPresentation ? { presentation: 'chat_v1', citationMap: presentation.citationMap || {}, partial: presentation.partial,
        conversationId: state.conversationId, taskId: presentation.task?.id || presentation.taskId,
        loadPreview: globalThis.ChatPresentation.previewLoader((url, init) => fetch(url, { credentials: 'same-origin', ...init }), sitePath('/api/qa/source-preview')),
      } : {}),
    });
  } catch {
    element.textContent = text;
  }
}

function detachTaskView() {
  interruptSendMotion();
  pendingQueueProjection = null;
  state.preparing = false;
  state.queueSubmitting = false;
  state.submissionPhase = '';
  state.recoveryRequired = false;
  state.nextQuestionInNewChat = false;
  latestControl.cancel();
  globalThis.ChatPresentation?.closeCard();
  state.viewEpoch += 1;
  state.controller?.abort();
  state.controller = null;
  state.activeTask = null;
  state.activeQueuedId = '';
  state.activeWebRequest = false;
  clearTimeout(state.queueTimer);
  busy(false);
}

// Prefer stable turn identity. Older history can contain the unfinished final pair.
function taskHistoryPrefix(messages, task) {
  const requestId = task.requestId || task.clientRequestId;
  let at = messages.findIndex(message => message.taskId === task.id
    || (requestId && (message.requestId || message.clientRequestId) === requestId));
  if (at < 0 && task.question) {
    const lastUser = messages.findLastIndex(message => message.role === 'user');
    const answer = messages[lastUser + 1];
    if (lastUser >= 0 && messages[lastUser].content === task.question
      && (lastUser === messages.length - 1 || answer?.complete === false || answer?.interrupted === true)) at = lastUser;
  }
  if (at >= 0 && messages[at].role !== 'user' && messages[at - 1]?.role === 'user') at -= 1;
  if (at >= 0 && messages[at].role === 'user') task.question ||= messages[at].content;
  return at < 0 ? messages : messages.slice(0, at);
}

async function restoreTaskView(messages = [], epoch = state.viewEpoch) {
  if (!state.durableTasksSupported || !state.conversationId) return false;
  const conversationId = state.conversationId;
  const records = taskStore.list().filter(row => row.conversationId === conversationId);
  try {
    const tasks = await taskClient.list(conversationId);
    if (epoch !== state.viewEpoch) return true;
    // Provider lists tasks newest-first; history timestamps describe completion,
    // not submission, so prefer the matching task receipt when it is available.
    const latest = tasks[0];
    const lastAnswer = messages.findLast(message => message.role === 'assistant'
      && message.complete !== false && !message.interrupted && message.content?.trim());
    const receiptIndex = lastAnswer?.taskId ? tasks.findIndex(item => item.id === lastAnswer.taskId) : -1;
    const historyAt = typeof lastAnswer?.createdAt === 'number' ? lastAnswer.createdAt : Date.parse(lastAnswer?.createdAt);
    const terminalAt = latest?.trace?.terminalAt;
    const unfinished = item => ['failed', 'cancelled', 'indeterminate'].includes(item?.status);
    const latestPartial = unfinished(latest) && (!latest.eventsExpired || latest.status === 'indeterminate') && (!lastAnswer || receiptIndex > 0
      || (receiptIndex < 0 && Number.isFinite(historyAt) && Number.isFinite(terminalAt) && terminalAt > historyAt)) ? latest : null;
    const candidates = tasks.filter(item => {
      if (item.eventsExpired && ['failed', 'cancelled'].includes(item.status)) {
        state.completedTasks.add(item.id);
        taskStore.forget(item.id);
        const requestId = item.requestId || item.clientRequestId;
        if (requestId) taskStore.forget(requestId);
        return false;
      }
      if (unfinished(item) && item !== latestPartial && !item.eventsExpired) {
        state.completedTasks.add(item.id);
        taskStore.forget(item.id);
        return false;
      }
      if (item.status === 'succeeded' && !item.eventsExpired && messages.some(message => message.role === 'assistant'
        && message.taskId === item.id && message.complete !== false && !message.interrupted && message.content?.trim())) {
        state.completedTasks.add(item.id);
        taskStore.forget(item.id);
        return false;
      }
      return true;
    });
    const task = candidates.find(item => item.status === 'running')
      || candidates.find(item => !isTerminalTask(item))
      || latestPartial
      || candidates.find(item => records.some(record => record.id === item.id
        || record.requestId === (item.requestId || item.clientRequestId)));
    if (task) {
      const record = records.find(row => row.id === task.id || row.requestId === (task.requestId || task.clientRequestId));
      const restored = { ...task, requestId: task.requestId || task.clientRequestId || record?.requestId };
      void streamAnswer(restored, null, { history: messages });
      return true;
    }
    const unresolved = taskStore.list().find(row => row.conversationId === conversationId && !row.jobId);
    if (unresolved) {
      if (unresolved.id) void streamAnswer({ ...unresolved, status: 'running' });
      else void streamAnswer(null, null, { record: unresolved });
      return true;
    }
    return false;
  } catch {
    if (epoch === state.viewEpoch) status(t('taskUnavailable'), true);
    return true;
  }
}

async function ask(raw, options = {}) {
  const text = raw.trim();
  if (!text || state.busy || state.preparing || state.recoveryRequired || !state.durableTasksSupported) return false;
  if (state.legacyMode) { status('请先新建会话，再使用原生知识库 Agent 提问。', true); return; }
  if (!state.conversationId && archiveConversationId) { archiveConversationId = ''; welcome(); }
  const epoch = state.viewEpoch;
  const catalog = modelPicker.pending();
  if (catalog) {
    state.preparing = true;
    updateSendButton();
    status(ui.locale === 'en' ? 'Checking available models…' : '正在核对可用模型…');
    try { await catalog; }
    finally { if (epoch === state.viewEpoch) { state.preparing = false; updateSendButton(); } }
    if (epoch !== state.viewEpoch || (!options.preserveDraft && question.value.trim() !== text)) return false;
  }
  const modelSelection = options.modelSelection || modelPicker.capture();
  if (modelSelection === null) return false;
  if (options.animate) options.projection = beginSendProjection(text);
  let conversationId = state.conversationId;
  const webRequested = options.sourceIntent ? options.sourceIntent === 'web' : state.webRequested;
  state.preparing = true;
  state.submissionPhase = conversationId ? 'sendingQuestion' : 'preparingConversation';
  updateSendButton();
  status(t(state.submissionPhase));
  let createdConversation = false;
  try {
    if (!conversationId) {
      const data = await api(sitePath('/api/qa/conversations'), { method: 'POST' });
      conversationId = data.conversation.conversationId;
      if (epoch === state.viewEpoch) setConversation(conversationId, true);
      createdConversation = true;
    }
    if (epoch === state.viewEpoch) {
      state.submissionPhase = 'sendingQuestion';
      updateSendButton();
      status(t(state.submissionPhase));
    }
    const input = { question: text, conversationId, requestId: crypto.randomUUID(), ...(modelSelection ? { modelSelection } : {}),
      ...(webRequested ? { sourceIntent: 'web' } : {}) };
    try {
      const { task } = await taskClient.submit(input);
      if (epoch === state.viewEpoch) {
        state.followLatest = true;
        void streamAnswer({ ...task, question: text, sourceIntent: input.sourceIntent }, null,
          { ...(options.preserveDraft ? {} : { clearDraft: text }), projection: options.projection });
      }
    } catch (error) {
      if (error.code !== 'submission_unknown') throw error;
      if (epoch === state.viewEpoch) {
        setProjectionLabel(options.projection, 'confirming');
        state.followLatest = true;
        void streamAnswer(null, null, { record: input, projection: options.projection, ...(options.preserveDraft ? {} : { clearDraft: text }) });
      }
    }
    if (createdConversation && epoch === state.viewEpoch) void loadConversations();
    return true;
  } catch (error) {
    if (epoch === state.viewEpoch) {
      interruptSendMotion();
      setProjectionLabel(options.projection, 'failed');
      status(userError(error), true);
    }
    return false;
  } finally {
    if (epoch === state.viewEpoch) { state.preparing = false; state.submissionPhase = ''; updateSendButton(); }
  }
}

async function streamAnswer(initialTask, job = null, pending = {}) {
  const controller = new AbortController();
  const epoch = state.viewEpoch;
  state.controller = controller;
  state.recoveryRequired = false;
  state.activeQueuedId = job?.id || '';
  busy(true);
  let task = initialTask;
  let reply, userMessage, content, lifecycle, processView, lifecycleTiming, lifecycleTicker = 0;
  let processCount = 0, processStart, lastView = null, settled = false, queuedReceipt = false;
  let restored = !pending.clearDraft && !pending.projection && !job;
  const replayed = restored;
  // Visible text is paced; copying and the final state always use the full value.
  const reveal = createStreamReveal((shown, soften, extra) => {
    if (!content || !current()) return;
    renderAnswer(content, shown.text, shown.sources, false, shown);
    softenTail(content, soften, extra);
    const copy = answerCopies.get(reply);
    if (copy) copy.text = lastView?.text || shown.text;
    scrollBottom({ smooth: true });
  }, { instant: () => reducedMotion() || document.hidden || typeof content?.animate !== 'function',
    held: () => { const selection = window.getSelection?.(); return Boolean(selection && !selection.isCollapsed && content?.lastElementChild?.contains(selection.focusNode)); } });
  const queueProjection = pending.record?.queue && pendingQueueProjection?.requestId === pending.record.requestId
    ? pendingQueueProjection : null;
  const current = () => !controller.signal.aborted && epoch === state.viewEpoch;
  const connectionNotice = phase => {
    if (!current()) return;
    if (Number.isFinite(lastView?.task.heldAt)) { status(t('taskHeld')); return; }
    if (phase === 'confirming') setProjectionLabel(pending.projection, 'confirming');
    if (phase !== 'connected') status(t(phase === 'confirming' ? 'taskConfirming' : 'taskReconnecting'));
    else status(t(lastView?.text ? 'taskGenerating' : state.activeTask?.status === 'queued' ? 'taskQueued' : 'taskConnecting'));
  };
  const beginTurn = (currentTask = task) => {
    if (reply) return;
    if (pending.history) renderThread(taskHistoryPrefix(pending.history, task), { restoring: true });
    const thread = currentThread();
    thread.querySelector('.chat-notice')?.remove();
    if (task.question) {
      if (pending.projection?.epoch === epoch && pending.projection.node.isConnected) {
        userMessage = pending.projection.node;
        setProjectionLabel(pending.projection, 'accepted');
      } else {
        userMessage = createMessage('user', task.question);
        thread.append(userMessage);
        animateContentIn(userMessage, { distance: 6, duration: 220 });
      }
    }
    const queued = currentTask.status === 'queued';
    reply = createMessage('assistant', queued ? '' : t('taskConnecting'));
    reply.dataset.taskId = task.id;
    content = reply.querySelector('.message-content');
    content.classList.toggle('typing', !queued);
    lifecycle = createAnswerLifecycle(reply, true);
    processView = createAnswerProcess(reply, { locale: ui.locale });
    lifecycleTiming = taskLifecycleTiming(currentTask);
    lifecycleTicker = startAnswerLifecycle(lifecycle, lifecycleTiming);
    thread.append(reply);
    fadeContentIn(reply, 320);
    if (userMessage && !pending.history) reserveTurn(userMessage);
    updateFloatingControls();
  };
  const update = view => {
    if (!current()) return;
    const replaced = lastView && lastView.attempt !== view.attempt;
    lastView = view;
    state.activeTask = view.task;
    const activeJob = state.queuedJobs.find(job => job.taskId === task.id);
    if (activeJob && (activeJob.status !== view.task.status || state.activeQueuedId !== activeJob.id)) {
      activeJob.status = view.task.status;
      state.activeQueuedId = activeJob.id;
      renderQueue();
    }
    beginTurn(view.task);
    if (replaced) {
      reply.querySelector('.answer-process')?.remove();
      processView = createAnswerProcess(reply, { locale: ui.locale });
      processCount = 0;
      processStart = undefined;
      lifecycle.trail?.remove();
      lifecycle.trail = createAnswerTrail(lifecycle, { locale: ui.locale, reduced: reducedMotion });
      lifecycle.append(lifecycle.querySelector('.answer-lifecycle-details'));
    }
    Object.assign(lifecycleTiming, taskLifecycleTiming(view.task, lifecycleTiming));
    const held = Number.isFinite(view.task.heldAt);
    lifecycleTiming.held = held;
    const step = view.process.findLast?.(item => item.status === 'running')?.phase;
    if (!held && view.text) lifecycleTiming.phase = 'generating';
    else if (view.task.status === 'running' && view.sourceCount) lifecycleTiming.phase = 'composing';
    else if (view.task.status === 'running' && step) lifecycleTiming.phase = { knowledge: 'retrieving', web: 'searching', answer: 'composing' }[step] || lifecycleTiming.phase;
    lifecycleTiming.sources = view.sourceCount || 0;
    lifecycleTiming.web = view.task.sourceIntent === 'web';
    lifecycle.trail?.update({ count: view.sourceCount, citationMap: view.citationMap });
    renderAnswerLifecycle(lifecycle, elapsedLifecycleTiming(lifecycleTiming));
    if (state.activeWebRequest) setWebRequestState(view.task.status === 'running' ? 'searching' : 'idle');
    if (view.task.status === 'queued' && !view.text && !view.process.length && !view.done) {
      status(t(held ? 'taskHeld' : 'taskQueued'));
      scrollBottom();
      return;
    }
    content.classList.toggle('typing', !view.text && view.task.status === 'running');
    // The reveal always renders a prefix of the full value; snapshots are never appended.
    if (view.text) { if (restored || replaced) reveal.adopt(view); else reveal.push(view); restored = false; }
    const seenAt = replayed ? undefined : performance.now();
    if (!replayed && lifecycleTiming.startedAt !== null) processStart ??= processView.start(lifecycleTiming.startedAt) ?? true;
    for (; processCount < view.process.length; processCount += 1) processView.push(view.process[processCount], seenAt);
    const copy = answerCopies.get(reply);
    if (copy) { copy.text = view.text; copy.sources = view.sources; }
    if (held || view.text) {
      status(t(held ? 'taskHeld' : 'taskGenerating'));
    } else scrollBottom({ smooth: true });
  };
  const frameUpdate = createFrameUpdater(update);
  try {
    if (!task) task = await taskClient.resolve(pending.record, { signal: controller.signal, onConnection: connectionNotice });
    if (!current()) return;
    task = { ...task, requestId: task.requestId || task.clientRequestId || pending.record?.requestId,
      question: task.question || pending.record?.question || queueProjection?.text, sourceIntent: task.sourceIntent || pending.record?.sourceIntent };
    taskClient.remember(task);
    setProjectionLabel(pending.projection, 'accepted');
    if (queueProjection) {
      queueProjection.state = 'accepted';
      if (question.value.trim() === queueProjection.text) { question.value = ''; resizeQuestion(); updateSendButton(); }
      activeSendMotion?.releaseSource();
      renderQueue();
    }
    state.activeTask = task;
    state.activeWebRequest = task.sourceIntent === 'web';
    setWebRequestState(state.activeWebRequest && task.status === 'running' ? 'searching' : 'idle');
    if (pending.clearDraft && question.value.trim() === pending.clearDraft) {
      question.value = ''; resizeQuestion(); question.blur(); updateSendButton();
    }
    if (pending.projection) activeSendMotion?.releaseSource();
    if (pending.clearDraft) state.webRequested = false;
    updateWebIntentControl();
    status(t(task.status === 'queued' ? 'taskQueued' : 'taskConnecting'));
    // Fresh submissions can show the accepted turn before the first snapshot.
    // Restored turns keep existing history until replay/history is verified.
    if (task.status === 'queued' || (pending.clearDraft && !isTerminalTask(task))) beginTurn();
    const view = await taskClient.subscribe(task, { signal: controller.signal, onUpdate: frameUpdate.schedule, onConnection: connectionNotice });
    frameUpdate.flush();
    if (!current()) return;
    if (view.task.status === 'succeeded' && !view.eventsExpired) await reveal.finish();
    reveal.dispose();
    if (!current()) return;
    if (view.eventsExpired) {
      const reference = view.task.history;
      if (reference?.conversationId !== task.conversationId || reference?.taskId !== task.id) throw new Error('invalid_task_history');
      const history = await api(sitePath(`/api/qa/conversations/${encodeURIComponent(reference.conversationId)}`));
      if (!current()) return;
      const messages = Array.isArray(history.messages) ? history.messages : [];
      const historicAnswer = messages.find(message => message.role === 'assistant' && message.taskId === task.id);
      if (view.task.status === 'indeterminate' && (!historicAnswer?.content?.trim() || historicAnswer.complete === false || historicAnswer.interrupted)) {
        state.nextQuestionInNewChat = true;
        state.recoveryRequired = true;
        status(ui.locale === 'en' ? 'Previous outcome is unknown. Your next question will start a new conversation.' : '上条结果未确认，下一条问题将在新对话中发送。', true);
        return;
      }
      if (!historicAnswer?.content?.trim()) throw Object.assign(new Error('task_history_unavailable'), {
        code: ['succeeded', 'failed', 'cancelled'].includes(view.task.status) ? 'expired_terminal_history_unavailable' : 'task_history_unavailable',
      });
      renderThread(messages, { restoring: true });
      settled = true;
      state.completedTasks.add(task.id);
      taskStore.forget(task.id);
      status(t(view.task.status === 'succeeded' ? 'taskDone'
        : { cancelled: 'taskCancelled', failed: 'taskFailed' }[view.task.status] || 'taskIndeterminate'));
      return;
    }
    settled = true;
    state.completedTasks.add(task.id);
    taskStore.forget(task.id);
    beginTurn();
    const complete = view.task.status === 'succeeded' && Boolean(view.text.trim()) && Boolean(view.done);
    const outcome = complete ? 'done' : view.task.status === 'cancelled' ? 'cancelled' : 'interrupted';
    renderAnswer(content, view.text, view.sources, true, { ...view, partial: !complete });
    globalThis.ChatModelPicker.renderSelection(reply, view.done?.modelSelection, ui.locale);
    content.classList.remove('typing');
    processView.settle(outcome, view.done);
    setSourceCount(reply, view.done?.source_count ?? view.done?.sourceCount ?? view.sourceCount);
    if (complete) globalThis.ChatPresentation?.renderSuggestions(reply, view.suggestions, question, true);
    settleAnswerLifecycle(lifecycle, lifecycleTicker, lifecycleTiming, outcome);
    lifecycleTicker = 0;
    answerCopies.get(reply)?.control.setReady(Boolean(view.text.trim()), { partial: !complete });
    if (complete) {
      const evidence = inspectSourceEvidence(view.done, task.sourceIntent === 'web', view.sources.length);
      setEvidenceStatus(reply, evidence, task.sourceIntent === 'web');
      if (task.sourceIntent === 'web') setWebRequestState(evidence.kind === 'none' ? 'idle' : evidence.kind === 'requested_web_found' ? 'verified' : 'missing');
      if (Number.isFinite(view.done.timing?.elapsed_ms)) renderAnswerLifecycle(lifecycle, {
        elapsedMs: view.done.timing.elapsed_ms, queueWaitMs: view.done.timing.queue_wait_ms || 0, outcome: 'done',
      });
      status(t('taskDone'));
    } else {
      const warning = window.ChatControls.failure(reply, { status: !['failed', 'cancelled'].includes(view.task.status) ? 'indeterminate' : view.task.status, hasAnswer: Boolean(view.text.trim()), locale: ui.locale, className: 'message-error', details: lifecycle?.querySelector('.answer-lifecycle-details')?.textContent });
      lifecycle.hidden = true;
      appendAnswerMeta(reply, warning);
      // The outcome is already beside this answer; don't repeat it at the composer.
      status('');
      if (task.sourceIntent === 'web') setWebRequestState('idle');
    }
    state.recoveryRequired = view.task.status === 'indeterminate' || (!complete && !['failed', 'cancelled'].includes(view.task.status));
    if (view.task.status === 'indeterminate') {
      state.nextQuestionInNewChat = true;
      status(ui.locale === 'en' ? 'Your next question will start a new conversation.' : '下一条问题将在新对话中发送，当前记录已保留。', true);
    }
    attachAnswerRetry(reply, { ...task, status: view.task.status }, complete ? 'again' : state.recoveryRequired ? 'recover' : 'retry', userMessage);
    scrollBottom();
    void loadConversations();
  } catch (error) {
    frameUpdate.flush();
    reveal.dispose();
    if (!current()) return;
    if (['submission_rejected', 'submission_cancelled'].includes(error.code)) {
      interruptSendMotion();
      setProjectionLabel(pending.projection, 'failed');
      if (queueProjection) { queueProjection.state = 'failed'; setProjectionLabel(queueProjection, 'failed'); renderQueue(); }
    }
    else if (!task) setProjectionLabel(pending.projection, 'confirming');
    if (error.code === 'submission_queued') {
      queuedReceipt = true;
      if (queueProjection) {
        queueProjection.state = 'accepted';
        if (question.value.trim() === queueProjection.text) { question.value = ''; resizeQuestion(); updateSendButton(); }
        activeSendMotion?.releaseSource();
        state.queuedJobs = [...state.queuedJobs.filter(job => job.id !== error.job.id), error.job];
        renderQueue();
      }
      status(t(error.job.status === 'paused' ? 'paused' : 'queued'));
    } else status(error.code === 'submission_rejected' ? userError(error)
      : t(error.code === 'submission_cancelled' ? 'taskCancelled' : 'taskUnavailable'), !reply);
    state.recoveryRequired = !['submission_rejected', 'submission_cancelled', 'submission_queued',
      'expired_terminal_history_unavailable'].includes(error.code);
    if (state.recoveryRequired && !reply && pending.record) {
      const thread = currentThread();
      let notice = thread.querySelector('.chat-notice');
      if (!notice) { notice = document.createElement('div'); notice.className = 'chat-notice'; thread.append(notice); }
      const actions = document.createElement('span'); actions.className = 'answer-tools';
      notice.replaceChildren(document.createTextNode(t(hasUnconfirmedSubmission() ? 'taskConfirming' : 'taskUnavailable')), actions);
      if (hasUnconfirmedSubmission()) status(t('taskConfirming'));
      attachAnswerRetry(notice, pending.record, 'recover');
    }
    if (reply) {
      if (state.recoveryRequired && task) attachAnswerRetry(reply, task, 'recover', userMessage);
      content.classList.remove('typing');
      renderAnswer(content, lastView?.text || '', lastView?.sources || [], true, { ...lastView, partial: true });
      const warning = window.ChatControls.failure(reply, { status: state.recoveryRequired ? 'indeterminate' : 'cancelled', hasAnswer: Boolean(lastView?.text?.trim()), locale: ui.locale, className: 'message-error', details: lifecycle?.querySelector('.answer-lifecycle-details')?.textContent });
      lifecycle.hidden = true;
      appendAnswerMeta(reply, warning);
      status('');
      processView?.settle('interrupted');
      settleAnswerLifecycle(lifecycle, lifecycleTicker, lifecycleTiming, 'interrupted');
      lifecycleTicker = 0;
      answerCopies.get(reply)?.control.setReady(Boolean(lastView?.text.trim()), { partial: true });
    }
  } finally {
    frameUpdate.dispose();
    reveal.dispose();
    if (lifecycleTicker) clearInterval(lifecycleTicker);
    if (current()) {
      state.controller = null; state.activeTask = null; state.activeQueuedId = '';
      state.activeWebRequest = false; busy(false);
      if (queuedReceipt) await syncQueue();
      else if (settled) {
        const pendingRecord = taskStore.list().find(row => row.conversationId === state.conversationId && !row.id && !row.jobId);
        if (pendingRecord) void streamAnswer(null, null, { record: pendingRecord });
        else await syncQueue();
      }
      updateCarouselTimer();
    }
  }
}

window.addEventListener('pagehide', detachTaskView);

function scrollBottom(options) { latestControl.pin(options); }

if (document.body.classList.contains('qa-embedded')) {
  hostBridge = createHostBridge(window, {
    onCommand: command => document.querySelector({ new: '#newChat', history: '#showHistory', more: '#moreToggle' }[command])?.click(),
    onPreferences: preferences => {
      Object.assign(ui, preferences);
      applyPreferences();
      if (main.classList.contains('is-empty')) welcome();
      renderConversationList();
    },
  });
  hostBridge.ready();
  window.addEventListener('pagehide', () => hostBridge.dispose(), { once: true });
}


queueMicrotask(() => void modelPicker.refresh(state.conversationId));
