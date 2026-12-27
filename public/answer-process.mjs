import { formatElapsed } from './turn-lifecycle.mjs';

export function createAnswerProcess(message, { locale = 'zh', history = [], facts } = {}) {
  let details, list;
  const entries = [];
  let last = null;
  // `at` is known only for steps seen live; restored steps carry no invented durations.
  const push = (item, at) => {
    if (globalThis.ChatPresentation) {
      const took = Number.isFinite(at) && last !== null && item.status === 'completed' ? formatElapsed(at - last, locale) : '';
      if (Number.isFinite(at) && item.status === 'completed') last = at;
      entries.push({ ...item, took });
      globalThis.ChatPresentation.renderProcess(message, entries);
      return;
    }
    if (item?.kind !== 'status' || typeof item.text !== 'string'
        || !item.text.length || item.text.length > 2048 || entries.length >= 40) return;
    if (entries.at(-1)?.text === item.text) return;
    if (!details) {
      details = message.ownerDocument.createElement('details');
      details.className = 'answer-process';
      details.open = true;
      const summary = message.ownerDocument.createElement('summary');
      summary.textContent = locale === 'en' ? 'Answer progress' : '回答过程';
      list = message.ownerDocument.createElement('ul');
      details.append(summary, list);
      message.querySelector('.message-content')?.before(details);
    }
    const row = message.ownerDocument.createElement('li');
    row.textContent = item.text;
    list.append(row);
    entries.push({ kind: 'status', text: item.text });
  };
  const settle = (outcome, facts) => {
    if (globalThis.ChatPresentation) { globalThis.ChatPresentation.renderProcess(message, entries, true, facts); return; }
    if (!details) return;
    details.dataset.outcome = outcome;
    if (outcome === 'done') details.open = false;
  };
  for (const item of Array.isArray(history) ? history : []) push(item);
  if (Array.isArray(history) && history.length) settle('done', facts);
  return { push, settle, start: at => { last = at; } };
}

// What has arrived so far, beside the live status: a rolling total and the sites behind it.
export function createAnswerTrail(host, { locale = 'zh', reduced = () => false } = {}) {
  const document = host.ownerDocument, seen = new Set(), waiting = [];
  const make = name => { const node = document.createElement('span'); node.className = name; return node; };
  const element = make('answer-trail'), total = make('answer-trail-total'), sites = make('answer-trail-sites'), name = make('answer-trail-name');
  element.append(total, sites, name); element.setAttribute('aria-hidden', 'true'); host.append(element);
  let shown = 0, target = 0, frame = 0, timer = 0;
  const write = value => { total.textContent = locale === 'en' ? `${value} sources` : `${value} 条`; };
  function roll(value) {
    if (value === target) return;
    const from = shown, start = performance.now(); target = value; cancelAnimationFrame(frame);
    if (reduced()) { shown = value; write(value); return; }
    const step = now => {
      const part = Math.min(1, Math.max(0, (now - start) / 520));
      shown = Math.round(from + (value - from) * (1 - (1 - part) ** 3)); write(shown);
      if (part < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  }
  function announce() {
    if (timer || !waiting.length) return;
    name.textContent = waiting.shift();
    if (!reduced()) name.animate?.([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none', offset: .2 },
      { opacity: 1, transform: 'none', offset: .8 }, { opacity: 0, transform: 'translateY(-8px)' }], { duration: 1100, easing: 'ease-out', fill: 'forwards' });
    timer = setTimeout(() => { timer = 0; if (waiting.length) announce(); else name.textContent = ''; }, 1100);
  }
  return {
    update({ count = 0, citationMap = {} }) {
      if (count > 0) roll(count);
      for (const entry of Object.values(citationMap)) for (const source of entry?.type === 'web' ? entry.sources || [] : []) {
        const url = globalThis.ChatPresentation?.webUrl(source?.url);
        const site = url && new URL(url).hostname.replace(/^www\./u, '');
        if (!site || seen.has(site)) continue;
        seen.add(site); waiting.push(site);
        if (seen.size <= 4) { const badge = make('answer-trail-site'); badge.textContent = site[0].toUpperCase(); sites.append(badge); }
        else { const more = sites.querySelector('.is-more') || sites.appendChild(make('answer-trail-site is-more')); more.textContent = `+${seen.size - 4}`; }
      }
      waiting.splice(0, waiting.length - 4); announce();
    },
    remove() { cancelAnimationFrame(frame); clearTimeout(timer); element.remove(); },
  };
}
