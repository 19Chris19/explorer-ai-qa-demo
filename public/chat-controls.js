(function (root) {
  'use strict';

  // The same controller is shipped by the Provider and website. Reading intent
  // belongs to user input; resizing or a new answer must not steal the scroll.
  function latest({ log, button, following, setFollowing, hasContent = () => true }) {
    let visible = false, lastTop = log.scrollTop, inputUntil = 0, touchY = null, dragging = false;
    let frame = null, jumping = false, glide = null;
    const gap = () => Math.max(0, log.scrollHeight - log.clientHeight - log.scrollTop);
    const now = () => root.performance.now();
    function refresh() {
      const distance = gap();
      visible = hasContent() && !following() && distance > (visible ? 48 : 120);
      button.dataset.visible = String(visible);
      button.setAttribute('aria-hidden', String(!visible));
      button.tabIndex = visible ? 0 : -1;
      if (!visible && root.document.activeElement === button) log.focus({ preventScroll: true });
    }
    function cancelJump() {
      if (frame !== null) root.cancelAnimationFrame(frame);
      frame = null; jumping = false;
    }
    function stopGlide() { if (glide !== null) root.cancelAnimationFrame(glide); glide = null; }
    function input(up = false) {
      inputUntil = now() + 1800;
      if (up) stopGlide();
      if (jumping || up) { cancelJump(); setFollowing(false); }
    }
    // New lines ease into view. Large gaps still snap, so following never lags behind.
    function ease() {
      glide = null;
      if (!following() || jumping || dragging) return;
      const target = Math.max(0, log.scrollHeight - log.clientHeight), rest = target - log.scrollTop;
      if (rest < 1) return;
      log.scrollTop += Math.max(1, rest * .16);
      lastTop = log.scrollTop;
      glide = root.requestAnimationFrame(ease);
    }
    function pin({ smooth = false } = {}) {
      // While a finger moves the page, the page belongs to the finger.
      if (dragging) { refresh(); return; }
      if (smooth && following() && !jumping && gap() < log.clientHeight * .6 && !root.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
        if (glide === null) ease();
        refresh(); return;
      }
      stopGlide();
      if (following() && !jumping) {
        log.scrollTop = log.scrollHeight;
        lastTop = log.scrollTop;
      }
      refresh();
    }
    function jump({ animate = false } = {}) {
      cancelJump(); setFollowing(true); refresh();
      if (!animate || root.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { pin(); return; }
      const start = log.scrollTop, started = now();
      jumping = true;
      const step = () => {
        const progress = Math.min(1, (now() - started) / 220);
        // Resolve the destination each frame so streaming growth is included.
        const target = Math.max(0, log.scrollHeight - log.clientHeight);
        log.scrollTop = start + (target - start) * (1 - (1 - progress) ** 3);
        lastTop = log.scrollTop;
        if (progress < 1) frame = root.requestAnimationFrame(step);
        else { frame = null; jumping = false; pin(); }
      };
      frame = root.requestAnimationFrame(step);
    }
    button.hidden = false;
    button.classList.add('chat-latest-control');
    button.addEventListener('click', event => { jump({ animate: event.detail > 0 }); log.focus({ preventScroll: true }); });
    log.addEventListener('wheel', event => input(event.deltaY < 0), { passive: true });
    // Touch events stay with the element first touched, even after streaming
    // replaces it, so the drag is followed on that element rather than on the log.
    log.addEventListener('touchstart', event => {
      const target = event.target;
      touchY = event.touches[0]?.clientY ?? null;
      const move = event => {
        const next = event.touches[0]?.clientY;
        if (Number.isFinite(next) && touchY !== null && Math.abs(next - touchY) > 1) { dragging = true; stopGlide(); input(next > touchY); }
        touchY = next ?? null;
      };
      const end = event => {
        if (event.touches?.length) return;
        target.removeEventListener('touchmove', move);
        for (const type of ['touchend', 'touchcancel']) target.removeEventListener(type, end);
        if (!dragging) return;
        // Momentum carries on after the finger leaves and is still the reader's scroll.
        dragging = false; inputUntil = now() + 2600; refresh();
      };
      target.addEventListener('touchmove', move, { passive: true });
      for (const type of ['touchend', 'touchcancel']) target.addEventListener(type, end);
    }, { passive: true });
    log.addEventListener('pointerdown', () => input());
    log.addEventListener('pointermove', event => { if (event.buttons) input(); });
    log.addEventListener('keydown', event => {
      if (['TEXTAREA', 'INPUT'].includes(event.target.tagName) || event.target.isContentEditable) return;
      if (['ArrowUp', 'PageUp', 'Home', 'ArrowDown', 'PageDown', 'End', ' '].includes(event.key)) {
        input(['ArrowUp', 'PageUp', 'Home'].includes(event.key));
      }
    });
    log.addEventListener('scroll', () => {
      const direction = log.scrollTop - lastTop;
      lastTop = log.scrollTop;
      if (!jumping && now() <= inputUntil) {
        if (direction < -0.5) setFollowing(false);
        else if (direction >= 0 && gap() <= 48) setFollowing(true);
      }
      refresh();
    }, { passive: true });
    root.addEventListener('pagehide', () => { cancelJump(); stopGlide(); });
    if (root.ResizeObserver) new root.ResizeObserver(() => pin()).observe(log);
    refresh();
    return { pin, refresh, jump, cancel() { cancelJump(); stopGlide(); } };
  }

  function retry({ host, label, run, disabled = () => false, onError = () => {} }) {
    const doc = host.ownerDocument;
    const button = doc.createElement('button');
    button.type = 'button'; button.className = 'answer-retry answer-action';
    button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10a9 9 0 1 1 2.6 8.4M3 4v6h6"/></svg><span class="chat-control-label"></span>';
    const status = doc.createElement('span'); status.className = 'retry-status'; status.setAttribute('role', 'status');
    let pending = false, consumed = false, lastState = '';
    const listeners = new Set();
    const refresh = () => {
      button.disabled = pending || consumed || disabled();
      button.setAttribute('aria-busy', String(pending));
      const text = label(pending ? 'pending' : consumed ? 'sent' : 'ready');
      button.querySelector('span').textContent = text;
      button.title = text; button.setAttribute('aria-label', text);
      const next = `${button.disabled}/${pending}/${text}`;
      if (next !== lastState) { lastState = next; for (const listener of listeners) listener(); }
    };
    const invoke = async () => {
      if (pending || consumed || disabled()) return;
      pending = true; status.textContent = ''; refresh();
      try { consumed = await run() === true; }
      catch (error) { status.textContent = onError(error) || ''; }
      finally { pending = false; refresh(); }
    };
    button.addEventListener('click', invoke);
    // Feedback follows both icons, so copy feedback never separates actions.
    const feedback = [...host.children].find(child => child.matches('.copy-status, .retry-status'));
    host.insertBefore(button, feedback || null); host.append(status); refresh();
    return { refresh, button, invoke, finished: () => consumed, subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); } };
  }



  // A concise outcome belongs to this answer, not to a blocking global alert.
  // Unknown outcomes are deliberately distinct from confirmed failures.
  function failure(host, { status = 'failed', hasAnswer = false, locale = 'zh', className = '', details = '' } = {}) {
    host.querySelector('.answer-outcome')?.remove();
    const note = host.ownerDocument.createElement('p');
    note.className = `answer-outcome ${className}`;
    note.dataset.outcome = status;
    note.setAttribute('role', 'status'); note.setAttribute('aria-atomic', 'true');
    const en = locale === 'en';
    note.textContent = status === 'indeterminate'
      ? en ? 'Result not yet confirmed. Check the original task.' : '结果尚无法确认，请先检查原任务。'
      : status === 'cancelled' ? en ? 'Answer stopped.' : '已停止回答。'
      : hasAnswer ? en ? 'Answer incomplete. Received text is kept.' : '回答未完成，已保留收到的内容。'
      : en ? 'Could not answer. Please retry.' : '暂时未能回答，请重试。';
    if (details) { const timing = host.ownerDocument.createElement('span'); timing.className = 'answer-outcome-time'; timing.textContent = ` · ${details}`; note.append(timing); }
    host.append(note);
    return note;
  }

  const copyIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect width="13" height="13" x="9" y="9" rx="3"/><path d="M5 15a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2"/></svg>';
  const editIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>';
  const doneIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m20 6-11 11-5-5"/></svg>';
  const actionServices = new WeakMap();
  function actionService(doc) {
    if (actionServices.has(doc)) return actionServices.get(doc);
    const win = doc.defaultView, bindings = new WeakMap();
    let hold = null, active = null, suppress = null;
    const selected = () => Boolean(win.getSelection()?.toString());
    function find(target) {
      const message = target?.closest?.('[data-message-actions]');
      return message && bindings.get(message);
    }
    function clearHold() { if (hold) { win.clearTimeout(hold.timer); hold.binding.message.classList.remove('is-pressed'); } hold = null; }
    function close() {
      if (!active) return;
      const previous = active; active = null;
      previous.unsubscribe?.(); previous.observer?.disconnect();
      previous.binding.button.setAttribute('aria-expanded', 'false');
      previous.binding.message.classList.remove('is-pressed');
      if (previous.dialog.open && previous.dialog.close) previous.dialog.close();
      leave(previous.dialog, previous.panel);
      if (previous.binding.button.isConnected) previous.binding.button.focus({ preventScroll: true });
    }
    // The menu shrinks back into the place it came from. Focus and input are
    // released first; what remains is only a picture.
    function leave(dialog, panel) {
      if (!panel.animate || win.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { dialog.remove(); return; }
      dialog.inert = true; dialog.setAttribute('open', '');
      panel.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.35)' }], { duration: 170, easing: 'cubic-bezier(.4, 0, .8, .4)', fill: 'forwards' })
        .finished.then(() => dialog.remove(), () => dialog.remove());
    }
    function open(binding, at = null) {
      clearHold(); close();
      if (!binding.message.isConnected) return;
      const labels = binding.labels();
      const dialog = doc.createElement('dialog'); dialog.className = 'message-action-dialog';
      dialog.setAttribute('aria-label', labels.title); dialog.setAttribute('aria-modal', 'true');
      const panel = doc.createElement('div'); panel.className = 'message-action-panel';
      const header = doc.createElement('div'); header.className = 'message-action-header';
      const title = doc.createElement('strong'); title.textContent = labels.title;
      const dismiss = doc.createElement('button'); dismiss.type = 'button'; dismiss.className = 'message-action-close';
      dismiss.setAttribute('aria-label', labels.close); dismiss.title = labels.close;
      dismiss.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m18 6-12 12M6 6l12 12"/></svg>';
      header.append(title, dismiss);
      const copy = doc.createElement('button'); copy.type = 'button'; copy.className = 'message-action-item'; copy.dataset.action = 'copy';
      copy.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2"/></svg><span></span>';
      copy.querySelector('span').textContent = labels.copy;
      const again = doc.createElement('button'); again.type = 'button'; again.className = 'message-action-item'; again.dataset.action = 'retry';
      again.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10a9 9 0 1 1 2.6 8.4M3 4v6h6"/></svg><span></span>';
      const caption = doc.createElement('p'); caption.className = 'message-action-caption';
      const feedback = doc.createElement('p'); feedback.className = 'message-action-feedback'; feedback.setAttribute('role', 'status');
      const edit = doc.createElement('button'); edit.type = 'button'; edit.className = 'message-action-item'; edit.dataset.action = 'edit';
      edit.innerHTML = `${editIcon}<span></span>`; edit.querySelector('span').textContent = labels.edit; edit.hidden = !binding.onEdit;
      edit.addEventListener('click', () => { close(); binding.onEdit(); });
      panel.append(header, copy, edit, again, caption, feedback); dialog.append(panel); doc.body.append(dialog);
      const refresh = () => {
        const action = binding.action;
        action?.refresh(); again.hidden = !action || action.finished?.() === true;
        again.disabled = !action || action.button.disabled;
        again.querySelector('span').textContent = action?.button.getAttribute('aria-label') || '';
        // Only the promise that matters is spelled out; a finished action leaves the menu.
        caption.textContent = action && binding.kind === 'recover' ? labels.recover : ''; caption.hidden = !caption.textContent || again.hidden;
      };
      refresh();
      active = { dialog, panel, binding, refresh, unsubscribe: binding.action?.subscribe(refresh) };
      // Disconnecting the conversation dismisses its menu. No per-message
      // global listeners or permanent observers survive a history rerender.
      active.observer = new win.MutationObserver(() => { if (!binding.message.isConnected) close(); });
      active.observer.observe(doc.body, { childList: true, subtree: true });
      binding.button.setAttribute('aria-expanded', 'true');
      if (dialog.showModal) dialog.showModal(); else dialog.setAttribute('open', '');
      // One rule for every way in: the menu grows out of what was touched. A right
      // click opens at the pointer; a held message keeps its words in view beside it.
      const trigger = binding.button.getBoundingClientRect(), bubble = binding.target.getBoundingClientRect();
      const from = at ? at.touch ? bubble : { top: at.y, bottom: at.y } : trigger.width ? trigger : bubble;
      const w = panel.offsetWidth, h = panel.offsetHeight, gap = at && !at.touch ? 0 : 6;
      const left = Math.max(12, Math.min(win.innerWidth - w - 12, at && !at.touch ? at.x : (at ? bubble : from).right - w));
      const below = from.bottom + gap, above = from.top - gap - h;
      const top = below + h <= win.innerHeight - 12 ? below : above >= 12 ? above : Math.max(12, Math.min(win.innerHeight - h - 12, (at?.y ?? below) - h / 2));
      panel.style.left = `${left}px`; panel.style.top = `${top}px`;
      const x = at ? at.x : (from.left + from.right) / 2, y = at ? at.y : (from.top + from.bottom) / 2;
      panel.style.transformOrigin = `${Math.max(0, Math.min(w, x - left))}px ${Math.max(0, Math.min(h, y - top))}px`;
      if (at?.touch) binding.message.classList.add('is-pressed');
      if (at) { panel.tabIndex = -1; panel.focus({ preventScroll: true }); } else copy.focus({ preventScroll: true });
      dismiss.addEventListener('click', close);
      dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
      dialog.addEventListener('click', event => { if (event.target === dialog) close(); });
      dialog.addEventListener('keydown', event => {
        if (event.key === 'Escape') { event.preventDefault(); close(); }
        if (event.key !== 'Tab') return;
        const nodes = [...panel.querySelectorAll('button,textarea')].filter(node => !node.disabled && !node.hidden);
        const at = nodes.indexOf(doc.activeElement), next = (at + (event.shiftKey ? -1 : 1) + nodes.length) % nodes.length;
        event.preventDefault(); nodes[next].focus({ preventScroll: true });
      });
      again.addEventListener('click', () => {
        const action = binding.action;
        action?.refresh(); if (!action || action.button.disabled) return;
        // Both entrances use the exact same single-flight action and task ID.
        close(); void action.invoke();
      });
      let copying = false;
      copy.addEventListener('click', async () => {
        if (copying) return;
        copying = true; copy.disabled = true;
        try {
          await win.navigator.clipboard.writeText(binding.getText());
          if (active?.dialog !== dialog) return;
          feedback.textContent = labels.copied; copy.classList.add('is-done'); copy.querySelector('span').textContent = labels.copied;
          copy.querySelector('svg').outerHTML = doneIcon;
          win.setTimeout(() => { if (active?.dialog === dialog) close(); }, 700);
        } catch {
          if (active?.dialog !== dialog) return;
          feedback.textContent = labels.select;
          let field = panel.querySelector('textarea');
          if (!field) { field = doc.createElement('textarea'); field.className = 'message-action-copytext'; field.readOnly = true; field.setAttribute('aria-label', labels.copy); panel.append(field); }
          field.value = binding.getText(); field.focus({ preventScroll: true }); field.select();
        } finally { copying = false; copy.disabled = false; }
      });
    }
    doc.addEventListener('pointerdown', event => {
      // A fresh press is intentional. Some touch browsers omit the hold's
      // compatibility click; never swallow the user's next backdrop tap.
      suppress = null;
      if (hold) { clearHold(); return; }
      const binding = find(event.target);
      if (!binding || event.pointerType !== 'touch' || event.isPrimary === false || selected()
          || event.target.closest('button,a,input,textarea')) return;
      binding.message.classList.add('is-pressed');
      const pending = { binding, x: event.clientX, y: event.clientY, id: event.pointerId };
      pending.timer = win.setTimeout(() => {
        if (hold !== pending) return;
        clearHold(); if (selected()) return;
        suppress = { binding, until: Date.now() + 1000 };
        open(binding, { x: pending.x, y: pending.y, touch: true });
      }, 500);
      hold = pending;
    }, true);
    doc.addEventListener('pointermove', event => {
      if (hold && (event.pointerId !== hold.id || Math.hypot(event.clientX - hold.x, event.clientY - hold.y) > 8)) clearHold();
    }, { capture: true, passive: true });
    for (const type of ['pointerup', 'pointercancel', 'scroll']) doc.addEventListener(type, clearHold, true);
    doc.addEventListener('selectionchange', () => { if (selected()) clearHold(); });
    doc.addEventListener('click', event => {
      if (suppress && Date.now() < suppress.until && (find(event.target) === suppress.binding || event.target === active?.dialog)) {
        // Releasing the hold can retarget its compatibility click to the new
        // modal backdrop. Consume that release, not the next intentional tap.
        event.preventDefault(); event.stopPropagation(); suppress = null;
      } else suppress = null;
    }, true);
    doc.addEventListener('contextmenu', event => {
      const binding = find(event.target);
      if (!binding || selected() || event.target.closest('input,textarea')) return;
      event.preventDefault();
      if (active?.binding !== binding) open(binding, { x: event.clientX, y: event.clientY, touch: event.pointerType === 'touch' });
    });
    win.addEventListener('pagehide', () => { clearHold(); close(); });
    const service = { bindings, open, close, update(binding) {
      if (active?.binding !== binding) return;
      active.unsubscribe?.(); active.unsubscribe = binding.action?.subscribe(active.refresh); active.refresh();
    } }; actionServices.set(doc, service); return service;
  }

  function messageActions({ message, target = message, getText, locale = () => 'zh', onEdit = null }) {
    const doc = message.ownerDocument, service = actionService(doc);
    if (service.bindings.has(message)) return service.bindings.get(message).control;
    const button = doc.createElement('button'); button.type = 'button'; button.className = 'message-actions-trigger';
    button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></svg>';
    button.setAttribute('aria-haspopup', 'dialog'); button.setAttribute('aria-expanded', 'false');
    const labels = () => locale() === 'en' ? {
      title: 'Message actions', close: 'Close', copy: 'Copy question', copied: 'Copied', select: 'Select the text below to copy.',
      edit: 'Edit and ask again', recover: 'Checks the original task without sending the question again.',
    } : {
      title: '消息操作', close: '关闭', copy: '复制问题', copied: '已复制', select: '请选择下方文字复制。',
      edit: '改一改再问', recover: '检查原任务，不会重新发送问题。',
    };
    // Pointer users get the same actions as a quiet row; touch keeps the long press.
    const quick = doc.createElement('div'); quick.className = 'message-quick';
    const tool = (icon, run) => {
      const node = doc.createElement('button'); node.type = 'button'; node.innerHTML = icon;
      node.addEventListener('click', () => run(node)); quick.append(node); return node;
    };
    const quickCopy = tool(copyIcon, async node => {
      try { await doc.defaultView.navigator.clipboard.writeText(getText()); } catch { service.open(binding); return; }
      node.innerHTML = doneIcon; node.classList.add('is-done');
      doc.defaultView.setTimeout(() => { node.innerHTML = copyIcon; node.classList.remove('is-done'); }, 1400);
    });
    const quickEdit = onEdit ? tool(editIcon, onEdit) : null;
    const binding = { message, target, getText, button, labels, onEdit, action: null, kind: '' };
    const refresh = () => {
      const text = labels();
      for (const [node, label] of [[button, text.title], [quickCopy, text.copy], [quickEdit, text.edit]]) {
        if (node) { node.title = label; node.setAttribute('aria-label', label); }
      }
    };
    const control = { button, refresh, setAction(action, kind = 'retry') { binding.action = action; binding.kind = kind; service.update(binding); } };
    binding.control = control; service.bindings.set(message, binding);
    message.dataset.messageActions = ''; target.classList.add('message-actions-target');
    message.append(quick, button); refresh();
    button.addEventListener('click', () => service.open(binding));
    return control;
  }

  root.ChatControls = { latest, retry, failure, messageActions };
})(typeof window === 'undefined' ? globalThis : window);
