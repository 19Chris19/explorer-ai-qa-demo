(function (root) {
  'use strict';
  const escape = value => String(value ?? '').replace(/&/gu, '&amp;').replace(/</gu, '&lt;')
    .replace(/>/gu, '&gt;').replace(/"/gu, '&quot;').replace(/'/gu, '&#39;');
  const labels = { knowledge: ['资料检索', 'Knowledge base'], web: ['联网搜索', 'Web search'], answer: ['回答生成', 'Writing'] };
  const english = () => root.document?.documentElement.lang === 'en' ? 1 : 0;
  const say = (zh, en) => english() ? en : zh;
  function webUrl(value) {
    try {
      const url = new URL(value);
      return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password
        && !/(^|\.)ima\.qq\.com$/iu.test(url.hostname)
        && ![...url.searchParams.keys(), ...new URLSearchParams(url.hash.slice(1)).keys()]
          .some(key => /token|cookie|credential|secret|password|authorization|api[_-]?key|signature/iu.test(key)) ? url.href : '';
    } catch { return ''; }
  }
  function target(href) {
    const match = /^@(context|index)-ref\?([^\s]+)$/u.exec(String(href || ''));
    if (!match) return null;
    const params = new URLSearchParams(match[2]);
    const id = params.get('id');
    return id && id.length <= 128 ? `${match[1]}:${id}` : null;
  }
  function citation(token, options = {}) {
    const key = target(token.href);
    const isStatic = /^@(ref|para-ref)$/u.test(String(token.href));
    if (!key && !isStatic) return null;
    if (token.chatInMath || !/^\d{1,6}(?:,\d{1,6})*$/u.test(token.text || '')) return escape(token.raw || token.text);
    const entry = options.citationMap?.[key];
    const targets = entry?.type === 'web' ? [...new Set((entry.sources || []).map(source => webUrl(source?.url)).filter(Boolean))] : [];
    const previewable = targets.length > 0;
    const content = escape(token.text);
    const label = `<span class="chat-citation-label">${content}</span>`;
    const kind = ['web', 'knowledge'].includes(entry?.type) ? entry.type : 'unknown';
    const classes = `chat-citation chat-citation-${kind}`;
    // A position in the append-only map ties marks to one source without exposing its upstream key.
    const ref = entry && kind !== 'unknown' ? ` data-ref="${Object.keys(options.citationMap).indexOf(key) + 1}"` : '';
    // Knowledge marks only point back into this answer; file and library names stay private.
    if (kind === 'knowledge') return `<sup class="${classes}"${ref}><button type="button" class="chat-citation-mark chat-citation-button" data-cited aria-label="${say('知识库资料', 'Knowledge source')} ${content}" aria-haspopup="dialog" aria-expanded="false">${label}</button></sup>`;
    if (!previewable) return `<sup class="${classes} chat-citation-static"${ref} aria-label="${say('引用', 'Reference')} ${content}"><span class="chat-citation-mark">${content}</span></sup>`;
    if (targets.length === 1) return `<sup class="${classes}"${ref}><a class="chat-citation-mark chat-citation-link" href="${escape(targets[0])}" target="_blank" rel="noopener noreferrer" data-citation-key="${escape(key)}" aria-label="${say(`打开网页引用 ${content}（新标签页）`, `Open web reference ${content} in a new tab`)}" aria-haspopup="dialog" aria-expanded="false" title="${say('悬停预览，点击打开网页', 'Hover to preview, click to open')}">${label}</a></sup>`;
    // A reference may explicitly point to several pages. Never pick one by order.
    return `<sup class="${classes}"${ref}><button type="button" class="chat-citation-mark chat-citation-button" data-citation-key="${escape(key)}" aria-label="${say(`选择网页引用 ${content}（${targets.length} 个来源）`, `Choose from ${targets.length} sources for reference ${content}`)}" aria-haspopup="dialog" aria-expanded="false" title="${say('此引用包含多个网页，请在预览卡片中选择', 'This reference covers several pages')}">${label}</button></sup>`;
  }
  function protectMath(tokens, state = { math: '' }) {
    for (const token of tokens || []) {
      if (token.type === 'link' && state.math) token.chatInMath = true;
      if (token.type === 'text' && !token.tokens) {
        for (const match of String(token.raw || token.text).matchAll(/(?<!\\)(\$\$|\$)/gu)) {
          if (!state.math) state.math = match[1]; else if (state.math === match[1]) state.math = '';
        }
      }
      if (!['code', 'codespan', 'link', 'image'].includes(token.type)) {
        if (token.tokens) protectMath(token.tokens, state);
        for (const item of token.items || []) protectMath(item.tokens, state);
        for (const cell of [...(token.header || []), ...(token.rows || []).flat()]) protectMath(cell.tokens, state);
      }
    }
  }
  const blocks = 'p, li, td, th, blockquote, h1, h2, h3, h4, h5, h6';
  // The words a mark supports: its own sentence, back to the previous sentence or mark.
  function passage(mark) {
    const document = mark.ownerDocument, block = mark.closest(blocks) || mark.parentElement;
    const walker = document.createTreeWalker(block, 4);
    let nodes = [], text = '', cut = 0, pending = false, ahead = false;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (mark.contains(node)) continue;
      if (!ahead && mark.compareDocumentPosition(node) & 4) {
        if (text.trim()) break;
        // Nothing precedes a leading mark, so it speaks for the sentence after it.
        ahead = true; nodes = []; text = ''; cut = 0; pending = false;
      }
      if (node.parentElement.closest('.chat-citation')) { pending = true; continue; }
      if (pending) { cut = text.length; pending = false; }
      nodes.push([node, text.length]); text += node.data;
    }
    if (ahead) text = /^.*?(?:[。！？；!?;\n]|\.\s|$)/su.exec(text)[0];
    const end = text.trimEnd().length;
    const words = value => value.replace(/[\s\p{P}]/gu, '');
    const body = text.slice(0, end).replace(/[\s\p{P}]+$/u, '');
    let start = Math.max(...['。', '！', '？', '；', '!', '?', ';', '. ', '\n'].map(stop => body.lastIndexOf(stop) + 1));
    if (cut > start && words(text.slice(cut, end)).length > 3) start = cut;
    while (start < end && /[\s，,、。；;.]/u.test(text[start])) start += 1;
    const place = offset => { const [node, from] = nodes.findLast(([, at]) => at <= offset) || nodes[0]; return [node, Math.min(node.length, offset - from)]; };
    if (!nodes.length || end <= start) return { text: block.textContent.trim(), block, range: null };
    const range = document.createRange(); range.setStart(...place(start)); range.setEnd(...place(end));
    return { text: text.slice(start, end).trim(), block, range };
  }
  let dim;
  function light(marks, hold = 0) {
    clearTimeout(dim);
    const document = root.document;
    document.querySelectorAll('.is-cited').forEach(node => node.classList.remove('is-cited'));
    root.CSS?.highlights?.delete('cited');
    if (!marks.length) return;
    const passages = marks.map(passage), ranges = passages.map(item => item.range).filter(Boolean);
    marks.forEach(mark => mark.classList.add('is-cited'));
    if (root.Highlight && root.CSS?.highlights) root.CSS.highlights.set('cited', new root.Highlight(...ranges));
    else passages.forEach(item => item.block.classList.add('is-cited'));
    if (hold) dim = setTimeout(() => light([]), hold);
  }
  const marksOf = (body, ref) => [...body.querySelectorAll(`.chat-citation[data-ref="${ref}"]`)];
  function locate(mark) {
    if (!mark?.isConnected) return;
    const still = root.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    mark.scrollIntoView?.({ block: 'center', behavior: still ? 'auto' : 'smooth' });
    light([mark], 2600);
    if (!still) mark.animate?.([{ transform: 'scale(1)' }, { transform: 'scale(1.7)' }, { transform: 'scale(1)' }], { delay: 260, duration: 620, easing: 'cubic-bezier(.34, 1.56, .64, 1)' });
  }
  const toolIcons = {
    copy: '<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
    download: '<path d="M12 3v12m-5-5 5 5 5-5M5 17v3h14v-3"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
    error: '<circle cx="12" cy="12" r="9"/><path d="M12 7v6m0 4h.01"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>',
  };
  const toolActions = { 'copy-table': 'copy', csv: 'download', 'copy-code': 'copy', 'close-citation': 'close' };
  const feedbackTimers = new WeakMap();
  function setToolIcon(node, icon) {
    node.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${toolIcons[icon]}</svg>`;
  }
  function button(document, action, label, disabled = false) {
    const node = document.createElement('button');
    node.type = 'button'; node.className = 'chat-tool'; node.dataset.chatAction = action;
    node.title = label; node.setAttribute('aria-label', label); node.disabled = disabled;
    if (toolActions[action]) {
      node.classList.add('chat-tool-icon'); node.dataset.chatLabel = label;
      setToolIcon(node, toolActions[action]);
    } else node.textContent = label;
    return node;
  }
  function showToolFeedback(node, success) {
    const action = node.dataset.chatAction;
    const label = success ? action === 'csv' ? say('表格已下载', 'Table downloaded') : action === 'copy-table' ? say('表格已复制', 'Table copied') : say('代码已复制', 'Code copied')
      : action === 'csv' ? say('下载失败，请重试', 'Download failed, try again') : say('复制失败，请重试', 'Copy failed, try again');
    root.clearTimeout(feedbackTimers.get(node));
    setToolIcon(node, success ? 'check' : 'error');
    node.classList.toggle('is-success', success); node.classList.toggle('is-error', !success);
    node.title = label; node.setAttribute('aria-label', label);
    feedbackTimers.set(node, root.setTimeout(() => {
      setToolIcon(node, toolActions[action]);
      node.classList.remove('is-success', 'is-error');
      node.title = node.dataset.chatLabel; node.setAttribute('aria-label', node.dataset.chatLabel);
      feedbackTimers.delete(node);
    }, 1500));
  }
  function validTable(table) {
    const width = table.querySelectorAll('thead tr:first-child th').length;
    const rows = [...table.querySelectorAll('tbody tr')];
    return width > 0 && rows.length > 0 && rows.every(row => row.children.length === width);
  }
  function decorate(container, options = {}) {
    const document = container.ownerDocument;
    const busy = options.streaming === true || options.answerComplete === false;
    for (const wrap of container.querySelectorAll('.answer-table-wrap')) {
      const table = wrap.querySelector('table');
      const tools = document.createElement('div'); tools.className = 'chat-table-tools';
      const disabled = busy || !validTable(table);
      tools.append(button(document, 'copy-table', say('复制表格', 'Copy table'), disabled), button(document, 'csv', say('下载表格（CSV）', 'Download table (CSV)'), disabled));
      if (options.partial) {
        const note = document.createElement('span'); note.className = 'chat-partial'; note.textContent = say('部分回答', 'Partial answer'); tools.append(note);
      }
      wrap.prepend(tools);
    }
    for (const pre of container.querySelectorAll('pre.answer-code')) {
      const language = /(?:^|\s)language-([\w+#.-]{1,24})/u.exec(pre.querySelector('code')?.className || '')?.[1];
      const head = document.createElement('div'); head.className = 'answer-code-head';
      const name = document.createElement('span'); name.textContent = language || say('代码', 'Code');
      head.append(name, button(document, 'copy-code', say('复制代码', 'Copy code'), busy));
      pre.prepend(head);
    }
  }
  function cleanTable(table) {
    const clone = table.cloneNode(true);
    clone.querySelectorAll('.chat-citation, button').forEach(node => node.remove());
    for (const node of [clone, ...clone.querySelectorAll('*')]) for (const attr of [...node.attributes]) node.removeAttribute(attr.name);
    return clone;
  }
  function tableRows(table) {
    return [...cleanTable(table).querySelectorAll('tr')].map(row => [...row.children]
      .map(cell => cell.innerHTML.replace(/<br\s*\/?\s*>/giu, '\n'))
      .map(html => { const cell = table.ownerDocument.createElement('div'); cell.innerHTML = html; return cell.textContent; }));
  }
  function spreadsheetCell(value) {
    const cell = String(value);
    return /^[\s\uFEFF]*[=+@-]/u.test(cell) && !/^-\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/u.test(cell.trim()) ? `'${cell}` : cell;
  }
  function csv(rows) {
    return '\uFEFF' + rows.map(row => row.map(value => `"${spreadsheetCell(value).replace(/"/gu, '""')}"`).join(',')).join('\r\n') + '\r\n';
  }
  function tsv(rows) {
    return rows.map(row => row.map(value => {
      const cell = spreadsheetCell(value);
      return /[\t\r\n"]/u.test(cell) ? `"${cell.replace(/"/gu, '""')}"` : cell;
    }).join('\t')).join('\r\n');
  }
  async function copyText(value) {
    if (root.navigator.clipboard?.writeText) return root.navigator.clipboard.writeText(value);
    throw new Error('clipboard unavailable');
  }
  async function copyTable(table) {
    const clone = cleanTable(table), rows = tableRows(table), plain = tsv(rows);
    [...clone.querySelectorAll('tr')].forEach((row, i) => [...row.children].forEach((cell, j) => {
      const safe = spreadsheetCell(rows[i][j]);
      if (safe !== rows[i][j]) cell.textContent = safe;
    }));
    if (root.ClipboardItem && root.navigator.clipboard?.write) {
      return root.navigator.clipboard.write([new root.ClipboardItem({
        'text/html': new root.Blob([clone.outerHTML], { type: 'text/html' }),
        'text/plain': new root.Blob([plain], { type: 'text/plain' }),
      })]);
    }
    // A copy event supplies both formats on older desktop browsers.
    const listener = event => { event.clipboardData.setData('text/html', clone.outerHTML);
      event.clipboardData.setData('text/plain', plain); event.preventDefault(); };
    root.document.addEventListener('copy', listener, { once: true });
    try { if (!root.document.execCommand('copy')) throw new Error('clipboard unavailable'); }
    finally { root.document.removeEventListener('copy', listener); }
  }

  // Whether more waits to the right, so its edge can fade instead of cutting words off.
  const scrollers = '.answer-table-wrap, .answer-code';
  const edge = node => node.toggleAttribute('data-more', node.scrollWidth - node.clientWidth - node.scrollLeft > 4);
  const bound = new WeakSet();
  let card, anchor, closing, touchActivation, restoringFocus = false, backdrop, modal = false;
  const coverTimeoutMs = 2000;
  let coverTimer, previewController, coverState, generation = 0, cleanup = [];
  // A loader (or image decoder) can ignore abort. Settle locally on cancellation
  // and consume its eventual result without letting it update the current card.
  function untilAborted(promise, signal) {
    return new Promise(resolve => {
      let settled = false;
      const finish = value => {
        if (settled) return;
        settled = true; signal.removeEventListener('abort', abort); resolve(value);
      };
      const abort = () => finish(null);
      signal.addEventListener('abort', abort, { once: true });
      Promise.resolve(promise).then(finish, () => finish(null));
      if (signal.aborted) abort();
    });
  }
  function narrow() { return root.matchMedia?.('(max-width: 640px)').matches === true; }
  function closeCard(restore = false) {
    clearTimeout(closing); clearTimeout(coverTimer); generation++;
    previewController?.abort(); previewController = null;
    for (const dispose of cleanup.splice(0)) dispose();
    const previous = anchor;
    previous?.setAttribute('aria-expanded', 'false'); previous?.removeAttribute('aria-controls');
    backdrop?.remove();
    if (card && modal && card.animate && !root.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      const ghost = card; ghost.inert = true; ghost.removeAttribute('id');
      ghost.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.35)' }], { duration: 170, easing: 'cubic-bezier(.4, 0, .8, .4)', fill: 'forwards' })
        .finished.then(() => ghost.remove(), () => ghost.remove());
    } else card?.remove();
    card = null; backdrop = null; anchor = null; modal = false;
    if (restore && previous?.isConnected) {
      const focus = () => { restoringFocus = true; previous.focus({ preventScroll: true }); restoringFocus = false; };
      focus();
      root.requestAnimationFrame?.(() => {
        const document = previous.ownerDocument;
        if (previous.isConnected && !card && [document.body, previous].includes(document.activeElement)) focus();
      });
    }
  }
  function positionCard(trigger) {
    if (!card) return;
    card.style.maxHeight = '';
    const rect = trigger.getBoundingClientRect();
    card.style.left = `${Math.max(8, Math.min(rect.left, root.innerWidth - card.offsetWidth - 8))}px`;
    const below = Math.max(0, root.innerHeight - rect.bottom - 8);
    const above = Math.max(0, rect.top - 8);
    const placeBelow = card.offsetHeight <= below || below >= above;
    card.style.maxHeight = `${Math.min(480, Math.max(80, placeBelow ? below : above))}px`;
    card.style.top = `${Math.max(8, placeBelow ? rect.bottom + 8 : rect.top - card.offsetHeight - 8)}px`;
    card.style.transformOrigin = `${rect.left + rect.width / 2 - card.offsetLeft}px ${placeBelow ? '-10px' : 'calc(100% + 10px)'}`;
  }
  function lockBackground(document) {
    const body = document.body, html = document.documentElement, y = root.scrollY || 0;
    const before = { overflow: body.style.overflow, position: body.style.position, top: body.style.top, width: body.style.width, htmlOverflow: html.style.overflow };
    body.style.overflow = 'hidden'; body.style.position = 'fixed'; body.style.top = `-${y}px`; body.style.width = '100%'; html.style.overflow = 'hidden';
    const inert = [...body.children].filter(node => node !== card && node !== backdrop).map(node => [node, node.inert]);
    for (const [node] of inert) node.inert = true;
    cleanup.push(() => {
      for (const [node, value] of inert) node.inert = value;
      for (const key of ['overflow', 'position', 'top', 'width']) body.style[key] = before[key];
      html.style.overflow = before.htmlOverflow;
      if (y) root.scrollTo(0, y);
    });
  }
  async function loadCovers(options, rows, ticket, state) {
    if (previewController || ticket !== generation || !card || state.expired || typeof options.loadPreview !== 'function') return;
    if (state.deadline && root.performance.now() >= state.deadline) { state.expired = true; return; }
    previewController = new root.AbortController();
    const controller = previewController;
    let deadlineTimer;
    const current = () => ticket === generation && !controller.signal.aborted && !state.expired
      && root.performance.now() < state.deadline;
    try {
      for (const row of rows) {
        const { source, open } = row;
        if (ticket !== generation || controller.signal.aborted) break;
        const rect = open.getBoundingClientRect(), bounds = card.getBoundingClientRect();
        if (state.attempted.has(source.sourceId) || rect.bottom < bounds.top || rect.top > bounds.bottom
          || !/^[a-f0-9]{64}$/u.test(source.sourceId || '')) continue;
        state.attempted.add(source.sourceId);
        if (!state.deadline) state.deadline = root.performance.now() + coverTimeoutMs;
        if (!current()) { state.expired = true; break; }
        if (!deadlineTimer) deadlineTimer = root.setTimeout(() => {
          state.expired = true; controller.abort();
        }, Math.max(0, state.deadline - root.performance.now()));
        const result = await untilAborted(options.loadPreview({ conversationId: options.conversationId, taskId: options.taskId,
          citationKey: anchor.dataset.citationKey, sourceId: source.sourceId }, controller.signal), controller.signal);
        if (!current()) break;
        if (!result?.blob) continue;
        const url = root.URL.createObjectURL(result.blob);
        const frame = open.ownerDocument.createElement('div'); frame.className = 'chat-source-cover';
        const image = open.ownerDocument.createElement('img'); image.alt = say('网页封面', 'Page cover'); image.decoding = 'async'; image.referrerPolicy = 'no-referrer';
        let release = true;
        try {
          const loaded = typeof image.decode === 'function' ? null : new Promise(resolve => {
            image.addEventListener('load', () => resolve(true), { once: true });
            image.addEventListener('error', () => resolve(false), { once: true });
          });
          image.src = url;
          const ready = await untilAborted(loaded || image.decode().then(() => true, () => false), controller.signal);
          if (!ready || !current() || !open.isConnected) continue;
          cleanup.push(() => root.URL.revokeObjectURL(url)); release = false;
        } finally { if (release) root.URL.revokeObjectURL(url); }
        image.addEventListener('error', () => frame.remove(), { once: true });
        frame.append(image); open.prepend(frame); positionCard(anchor);
      }
    } catch { /* Optional media never changes answer or source text. */ }
    finally { root.clearTimeout(deadlineTimer); if (previewController === controller) previewController = null; }
  }
  function showCard(trigger, options, sheet = false, state = { deadline: 0, expired: false, attempted: new Set() }) {
    if (restoringFocus) return;
    const entry = options.citationMap?.[trigger.dataset.citationKey];
    const cited = trigger.hasAttribute('data-cited');
    const sources = entry?.type === 'web' ? (entry.sources || []).filter(source => webUrl(source.url)) : [];
    if (!sources.length && !cited) return;
    if (anchor === trigger && card?.isConnected && modal === sheet) { clearTimeout(closing); return; }
    closeCard(); anchor = trigger; modal = sheet; coverState = state;
    const document = trigger.ownerDocument, ticket = generation;
    card = document.createElement('div'); card.className = `chat-citation-card${sheet ? ' chat-citation-pop' : ''}`; card.id = 'chat-citation-card';
    card.setAttribute('role', 'dialog'); const heading = `${cited ? say('知识库资料', 'Knowledge source') : say('网页来源', 'Web source')} · ${trigger.textContent}`;
    card.setAttribute('aria-label', heading);
    if (sheet) {
      card.setAttribute('aria-modal', 'true');
      backdrop = document.createElement('div'); backdrop.className = 'chat-citation-backdrop'; backdrop.setAttribute('aria-hidden', 'true');
      backdrop.addEventListener('click', () => closeCard(true));
      // Reaching past the card to move the page also puts it away.
      backdrop.addEventListener('touchmove', () => closeCard(true), { passive: true }); document.body.append(backdrop);
    }
    const close = button(document, 'close-citation', say('关闭引用', 'Close reference')); close.classList.add('chat-card-close');
    close.addEventListener('click', () => closeCard(true)); card.append(close);
    const content = document.createElement('div'); content.className = 'chat-citation-sources';
    const rows = [];
    if (cited) {
      const marks = marksOf(trigger.closest('.message-content') || trigger.getRootNode(), trigger.parentElement.dataset.ref);
      const name = document.createElement('strong'); name.className = 'chat-source-title';
      name.textContent = `${heading} · ${say(`支撑 ${marks.length} 处`, `${marks.length} ${marks.length > 1 ? 'passages' : 'passage'}`)}`;
      content.append(name, ...marks.map(mark => passageButton(document, mark, mark === trigger.parentElement)));
      card.classList.add('is-knowledge');
    }
    for (const source of sources) {
      const section = document.createElement('section');
      const open = document.createElement('a'); open.href = webUrl(source.url); open.target = '_blank';
      open.rel = 'noopener noreferrer'; open.className = 'chat-source-open';
      open.setAttribute('aria-label', `${source.title || say('网页来源', 'Web page')}${say('（新标签页打开）', ' (opens in a new tab)')}`);
      const title = document.createElement('strong'); title.className = 'chat-source-title'; title.textContent = source.title || say('网页来源', 'Web page');
      const domain = document.createElement('small'); domain.className = 'chat-source-domain'; domain.textContent = new URL(webUrl(source.url)).hostname;
      const excerpt = document.createElement('p'); excerpt.className = 'chat-source-excerpt';
      excerpt.textContent = source.snippet || say('该网页未提供内容摘录', 'This page offered no excerpt');
      if (!source.snippet) excerpt.classList.add('is-empty');
      open.append(title, domain, excerpt); section.append(open); content.append(section); rows.push({ source, open });
    }
    card.append(content); document.body.append(card);
    trigger.setAttribute('aria-expanded', 'true'); trigger.setAttribute('aria-controls', card.id);
    if (sheet) { lockBackground(document); close.focus({ preventScroll: true }); }
    positionCard(trigger);
    card.addEventListener('focusout', event => { if (!modal && event.relatedTarget !== anchor && !card?.contains(event.relatedTarget)) closeCard(); });
    card.addEventListener('pointerenter', () => clearTimeout(closing));
    card.addEventListener('pointerleave', () => { if (!modal) closing = setTimeout(() => { if (!card?.contains(document.activeElement)) closeCard(); }, 180); });
    coverTimer = setTimeout(() => loadCovers(options, rows, ticket, state), sheet ? 0 : 300);
    // Scroll is a new explicit view of another card, not a background retry loop.
    content.addEventListener('scroll', () => {
      clearTimeout(coverTimer); coverTimer = setTimeout(() => loadCovers(options, rows.filter(row => !row.open.querySelector('img')), ticket, state), 300);
    }, { passive: true });
  }
  function passageButton(document, mark, here) {
    const node = document.createElement('button'); node.type = 'button'; node.className = 'chat-passage';
    node.textContent = passage(mark).text; if (here) node.setAttribute('aria-current', 'true');
    node.addEventListener('click', () => { closeCard(); locate(mark); });
    return node;
  }
  function bind(element, options = {}) {
    if (anchor && !anchor.isConnected) closeCard();
    if (anchor && element.contains(anchor) && card) {
      const key = anchor.dataset.citationKey;
      if (JSON.stringify(element.chatPresentation?.citationMap?.[key]) !== JSON.stringify(options.citationMap?.[key])) {
        const sources = entry => entry?.type === 'web' ? (entry.sources || []).filter(source => webUrl(source.url)) : [];
        const previous = sources(element.chatPresentation?.citationMap?.[key]), next = sources(options.citationMap?.[key]);
        const sameTargets = previous.length === next.length && previous.every((source, index) =>
          webUrl(source.url) === webUrl(next[index].url) && source.sourceId === next[index].sourceId);
        if (sameTargets) {
          // Late text metadata must neither retry a cover nor remove one already
          // decoded within the deadline. Keep the original request and nodes.
          [...card.querySelectorAll('.chat-source-open')].forEach((open, index) => {
            const source = next[index];
            open.setAttribute('aria-label', `${source.title || say('网页来源', 'Web page')}${say('（新标签页打开）', ' (opens in a new tab)')}`);
            open.querySelector('.chat-source-title').textContent = source.title || say('网页来源', 'Web page');
            const excerpt = open.querySelector('.chat-source-excerpt');
            excerpt.textContent = source.snippet || say('该网页未提供内容摘录', 'This page offered no excerpt'); excerpt.classList.toggle('is-empty', !source.snippet);
          });
          positionCard(anchor);
        } else {
          const trigger = anchor, focused = card.contains(element.ownerDocument.activeElement), wasModal = modal, state = coverState;
          closeCard(); showCard(trigger, options, wasModal, state);
          if (focused) card?.querySelector('button, a')?.focus();
        }
      }
    }
    element.chatPresentation = options;
    element.querySelectorAll(scrollers).forEach(edge);
    if (bound.has(element)) return;
    bound.add(element);
    element.addEventListener('scroll', event => { if (event.target.matches?.(scrollers)) edge(event.target); }, { capture: true, passive: true });
    if (root.ResizeObserver) new root.ResizeObserver(() => element.querySelectorAll(scrollers).forEach(edge)).observe(element);
    element.addEventListener('pointerdown', event => {
      const trigger = event.target.closest?.('[data-citation-key]');
      touchActivation = trigger && ['touch', 'pen'].includes(event.pointerType)
        ? { trigger, at: root.performance.now() } : null;
    });
    element.addEventListener('pointercancel', () => { touchActivation = null; });
    element.addEventListener('pointerover', event => {
      if (modal || ['touch', 'pen'].includes(event.pointerType)) return;
      const mark = event.target.closest?.('.chat-citation[data-ref]');
      if (mark) light(marksOf(element, mark.dataset.ref));
      const trigger = event.target.closest?.('[data-citation-key]');
      if (trigger) showCard(trigger, element.chatPresentation);
    });
    element.addEventListener('pointerout', event => {
      if (modal) return;
      if (event.target.closest?.('.chat-citation[data-ref]')) light([]);
      if (event.target.closest?.('[data-citation-key]') && !card?.contains(event.relatedTarget)) {
        closing = setTimeout(() => { if (anchor !== element.ownerDocument.activeElement && !card?.contains(element.ownerDocument.activeElement)) closeCard(); }, 180);
      }
    });
    element.addEventListener('focusin', event => {
      const trigger = event.target.closest?.('[data-citation-key]');
      if (trigger && !modal && touchActivation?.trigger !== trigger) showCard(trigger, element.chatPresentation, narrow());
    });
    element.addEventListener('focusout', event => {
      if (!modal && !card?.contains(event.relatedTarget) && !event.relatedTarget?.closest?.('[data-citation-key], [data-cited]')) closeCard();
    });
    element.addEventListener('keydown', event => {
      const trigger = event.target.closest?.('[data-citation-key]');
      if (trigger && ['ArrowDown', 'Tab'].includes(event.key) && !event.shiftKey && anchor === trigger && card) {
        event.preventDefault(); card.querySelector('button, a')?.focus();
      }
    });
    element.addEventListener('click', async event => {
      const cited = event.target.closest?.('[data-cited]');
      if (cited) {
        if (anchor === cited) { closeCard(true); return; }
        showCard(cited, element.chatPresentation, narrow()); if (event.detail === 0) card?.querySelector('.chat-passage')?.focus(); return;
      }
      const trigger = event.target.closest?.('[data-citation-key]');
      if (trigger) {
        const entry = element.chatPresentation.citationMap?.[trigger.dataset.citationKey];
        const targets = entry?.type === 'web' ? [...new Set((entry.sources || []).map(source => webUrl(source?.url)).filter(Boolean))] : [];
        const activation = touchActivation; touchActivation = null;
        const touch = ['touch', 'pen'].includes(event.pointerType) || (!event.pointerType && event.detail !== 0
          && activation?.trigger === trigger && root.performance.now() - activation.at < 1000);
        if (trigger.tagName === 'A' && targets.length === 1 && trigger.href === targets[0] && !touch && !narrow()) {
          closeCard(); return;
        }
        event.preventDefault(); showCard(trigger, element.chatPresentation, touch || narrow());
        if (event.detail === 0 && !touch) card?.querySelector('button, a')?.focus(); return;
      }
      const control = event.target.closest?.('[data-chat-action]');
      if (!control || control.disabled) return;
      const action = control.dataset.chatAction;
      try {
        if (action === 'copy-code') await copyText(control.closest('pre').querySelector('code')?.textContent || '');
        else if (action === 'copy-table') await copyTable(control.closest('.answer-table-wrap').querySelector('table'));
        else if (action === 'csv') {
          const table = control.closest('.answer-table-wrap').querySelector('table');
          const url = root.URL.createObjectURL(new root.Blob([csv(tableRows(table))], { type: 'text/csv;charset=utf-8' }));
          const link = element.ownerDocument.createElement('a'); link.href = url; link.download = 'table.csv'; link.click();
          setTimeout(() => root.URL.revokeObjectURL(url), 1000);
        } else return;
        showToolFeedback(control, true);
      } catch { showToolFeedback(control, false); }
    });
  }
  function previewLoader(fetchImpl, base) {
    return async (reference, signal) => {
      if (!reference.conversationId || !reference.taskId || !reference.sourceId) return null;
      const query = new URLSearchParams(reference);
      const response = await fetchImpl(`${base}?${query}`, { signal });
      if (!response.ok || (await response.json()).status !== 'ready' || signal.aborted) return null;
      const image = await fetchImpl(`${base}/image?${query}`, { signal });
      const type = (image.headers.get('content-type') || '').split(';')[0];
      if (!image.ok || !['image/png', 'image/jpeg', 'image/webp'].includes(type)) { await image.body?.cancel(); return null; }
      const reader = image.body.getReader(), chunks = []; let size = 0;
      const cancel = () => { void reader.cancel().catch(() => {}); };
      signal.addEventListener('abort', cancel, { once: true });
      try {
        if (signal.aborted) { cancel(); return null; }
        while (true) { const { done, value } = await reader.read(); if (done) break; size += value.length;
          if (signal.aborted || size > 512 * 1024) { await reader.cancel(); return null; } chunks.push(value); }
      } finally { signal.removeEventListener('abort', cancel); reader.releaseLock(); }
      if (signal.aborted) return null;
      return { blob: new root.Blob(chunks, { type }) };
    };
  }
  function renderSuggestions(container, values, input, disabled = false) {
    const questions = [...new Set((Array.isArray(values) ? values : []).filter(value => typeof value === 'string' && value.trim() && value.length <= 2000))].slice(0, 3);
    let section = container.querySelector(':scope > .chat-suggestions');
    if (!questions.length) { section?.remove(); return; }
    if (!section) { section = container.ownerDocument.createElement('div'); section.className = 'chat-suggestions'; container.append(section); }
    if (section.dataset.questions !== JSON.stringify(questions)) {
      section.replaceChildren(); section.dataset.questions = JSON.stringify(questions);
      section.setAttribute('aria-label', say('继续追问', 'Ask next'));
      for (const question of questions) {
        const control = button(container.ownerDocument, 'suggestion', question);
        control.addEventListener('click', () => {
          if (control.disabled || input.value.trim()) return;
          input.value = question; input.dispatchEvent(new root.Event('input', { bubbles: true }));
          if (!root.matchMedia?.('(pointer: coarse)')?.matches) input.focus({ preventScroll: true });
        }); section.append(control);
      }
    }
    for (const control of section.querySelectorAll('button')) {
      control.disabled = disabled || Boolean(input.value.trim());
      control.title = input.value.trim() ? say('请先处理输入框中的草稿', 'Clear the draft in the box first') : say('填入输入框，编辑后发送', 'Fill the box, then edit and send');
    }
  }
  function renderProcess(container, values, complete = false, facts = {}) {
    const steps = new Map();
    for (const step of values || []) {
      if (Object.hasOwn(labels, step?.phase) && ['running', 'completed', 'failed', 'cancelled'].includes(step.status)) steps.set(step.phase, step);
    }
    let details = container.querySelector(':scope > .chat-process');
    if (!steps.size) { details?.remove(); return; }
    if (!details) {
      details = container.ownerDocument.createElement('details'); details.className = 'chat-process';
      const summary = container.ownerDocument.createElement('summary'); summary.textContent = say('回答过程', 'How it was answered');
      details.append(summary, container.ownerDocument.createElement('ol'));
      const body = container.querySelector(':scope > .message-content, :scope > .answer-markdown');
      if (body) body.before(details); else container.prepend(details);
    }
    if (complete && details.dataset.settled !== 'true') { details.open = false; details.dataset.settled = 'true'; }
    const list = details.querySelector('ol'); list.replaceChildren();
    for (const [phase, step] of steps) {
      const item = container.ownerDocument.createElement('li'); item.dataset.stepId = `chat:${phase}`; item.dataset.status = step.status;
      const count = Number(facts[`${phase}_source_count`]);
      item.textContent = [labels[phase][english()],
        { running: complete ? ['已中断', 'interrupted'] : ['进行中', 'in progress'], completed: ['已完成', 'done'], failed: ['未完成', 'incomplete'], cancelled: ['已停止', 'stopped'] }[step.status][english()],
        count > 0 ? say(`${count} 条资料`, `${count} sources`) : '', step.took || ''].filter(Boolean).join(' · ');
      list.append(item);
    }
  }
  // One row under the answer: what the text actually cites, and where. Without marks only the retrieved total is known.
  function renderSources(container, total) {
    const document = container.ownerDocument, body = container.querySelector(':scope > .message-content');
    const wasOpen = container.querySelector(':scope > .answer-sources')?.dataset.open === 'true';
    container.querySelectorAll(':scope > :is(.source-count, .answer-sources)').forEach(node => node.remove());
    const count = Number.isSafeInteger(Number(total)) ? Math.max(0, Number(total)) : 0;
    const rows = new Map(), entries = Object.values(body?.chatPresentation?.citationMap || {});
    // One row per page or knowledge entry, even when a mark names several pages.
    for (const mark of body?.querySelectorAll('.chat-citation[data-ref]') || []) {
      const entry = entries[mark.dataset.ref - 1]; if (!entry) continue;
      const pages = entry.type === 'web' ? (entry.sources || []).filter(source => webUrl(source?.url)) : [];
      for (const page of pages.length ? pages : [null]) {
        const id = page ? webUrl(page.url) : mark.dataset.ref;
        if (!rows.has(id)) rows.set(id, { type: entry.type, page, marks: new Set(), numbers: new Set() });
        rows.get(id).marks.add(mark); rows.get(id).numbers.add(mark.textContent.trim());
      }
    }
    if (!count && !rows.size) return [];
    const toggle = document.createElement(rows.size ? 'button' : 'div'); toggle.className = 'source-count';
    if (!rows.size) { toggle.textContent = say(`检索资料 ${count} 条`, `${count} sources retrieved`); return [toggle]; }
    toggle.type = 'button'; toggle.textContent = say(`参考资料 ${rows.size}`, `${rows.size} ${rows.size > 1 ? 'references' : 'reference'}`);
    const panel = document.createElement('div'); panel.className = 'answer-sources';
    const inner = document.createElement('div'); panel.append(inner);
    const note = document.createElement('p'); note.className = 'answer-sources-note';
    note.textContent = count > rows.size ? say(`正文引用了 ${rows.size} 条，共检索到 ${count} 条`, `${rows.size} cited in the text, ${count} retrieved`) : say('点一条，回到正文里引用它的地方', 'Pick one to see where the text uses it');
    const list = document.createElement('ol'); inner.append(note, list);
    for (const row of rows.values()) {
      const marks = [...row.marks], url = row.page && webUrl(row.page.url);
      const item = document.createElement('li'); item.className = `answer-source is-${row.type}`;
      const go = document.createElement('button'); go.type = 'button'; go.className = 'answer-source-go';
      const number = document.createElement('span'); number.className = 'answer-source-number'; number.textContent = [...row.numbers].slice(0, 3).join(' ');
      const text = document.createElement('span'); text.className = 'answer-source-text';
      const title = document.createElement('strong'), detail = document.createElement('small');
      const places = marks.length > 1 ? say(`${marks.length} 处引用`, `cited ${marks.length} times`) : '';
      title.textContent = url ? row.page.title || say('网页来源', 'Web page') : `“${passage(marks[0]).text}”`;
      detail.textContent = [url ? new URL(url).hostname : say('知识库资料', 'Knowledge base'), places].filter(Boolean).join(' · ');
      text.append(title, detail); go.append(number, text); item.append(go);
      let turn = 0;
      go.addEventListener('click', () => locate(marks[turn++ % marks.length]));
      go.addEventListener('pointerenter', event => { if (event.pointerType === 'mouse') light(marks); });
      go.addEventListener('pointerleave', event => { if (event.pointerType === 'mouse' && !turn) light([]); });
      if (url) {
        const open = document.createElement('a'); open.className = 'answer-source-open'; open.href = url; open.target = '_blank'; open.rel = 'noopener noreferrer';
        open.setAttribute('aria-label', say('打开网页（新标签页）', 'Open page in a new tab')); open.title = say('打开网页', 'Open page');
        open.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 16 17 7M9 7h8v8"/></svg>';
        item.append(open);
      }
      list.append(item);
    }
    const show = open => { panel.dataset.open = String(open); panel.inert = !open; toggle.setAttribute('aria-expanded', String(open)); };
    toggle.addEventListener('click', () => {
      show(panel.dataset.open !== 'true');
      // Once unfolded, bring it clear of the composer.
      if (panel.dataset.open === 'true') setTimeout(() => panel.scrollIntoView?.({ block: 'nearest', behavior: root.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }), 240);
    });
    show(wasOpen);
    return [toggle, panel];
  }
  if (root.document) {
    root.document.addEventListener('pointerdown', event => { if (card && !modal && !card.contains(event.target) && !event.target.closest?.('[data-citation-key], [data-cited]')) closeCard(); });
    root.document.addEventListener('keydown', event => {
      if (!card) return;
      if (event.key === 'Escape') { event.preventDefault(); closeCard(true); return; }
      if (modal && event.key === 'Tab') {
        const focusable = [...card.querySelectorAll('button:not([disabled]), a[href]')], first = focusable[0], last = focusable.at(-1);
        if (!card.contains(root.document.activeElement) || (event.shiftKey && root.document.activeElement === first)) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && root.document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    });
    root.document.addEventListener('focusin', event => { if (modal && card && !card.contains(event.target)) card.querySelector('.chat-card-close')?.focus(); });
    root.document.addEventListener('scroll', () => { if (anchor && !anchor.isConnected) closeCard(); }, true);
    root.addEventListener('resize', () => { if (anchor?.isConnected && card) positionCard(anchor); });
  }
  function stableHtml(element) {
    return element.outerHTML.replace(/ data-more=""/gu, '').replace(/ aria-controls="chat-citation-card"/gu, '')
      .replace(/ aria-expanded="true"/gu, ' aria-expanded="false"');
  }
  root.ChatPresentation = { stableHtml, citation, protectMath, decorate, bind, closeCard, renderSuggestions, renderProcess, renderSources,
    webUrl, previewLoader, tableRows, csv, tsv, spreadsheetCell, copyTable };
})(globalThis);
