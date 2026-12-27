import assert from 'node:assert/strict';

// The Page surface is just goto/evaluate/cdp. Locally this runs inside Ego Lite;
// CI uses the adapter in scripts/check-mobile-ui.mjs. Touches use native CDP input,
// not element.click(), so overlapping transparent targets fail this regression.
export async function runMobileUiChecks(page, baseUrl, paths = ['/', '/embed.html'], onProgress = () => {}) {
  const results = [];
  const evaluate = (fn, value) => value === undefined ? page.evaluate(fn) : page.evaluate(fn, value);
  // Background tabs throttle animation frames. Bound layout settling so local
  // browser acceptance does not wait seconds for every individual touch.
  const frames = () => evaluate(() => new Promise(resolve => {
    const timer = setTimeout(resolve, 50);
    requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(timer); resolve(); }));
  }));
  const tap = async point => {
    await page.cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
    await page.cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const close = async () => {
    await evaluate(() => { for (const animation of document.querySelector('.chat-citation-pop:not([inert])').getAnimations()) animation.finish(); });
    const point = await evaluate(() => { const r = document.querySelector('.chat-citation-pop:not([inert]) .chat-card-close').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    await tap(point); await frames();
    assert.equal(await evaluate(() => !!document.querySelector('.chat-citation-pop:not([inert])')), false); // A leaving card is only a picture.
  };
  for (const path of paths) {
    await page.cdp('Page.bringToFront', {});
    await page.goto(`${baseUrl}${path}`);
    await evaluate(() => new Promise(resolve => { const check = () => window.mobileFixtureReady ? resolve() : setTimeout(check, 10); check(); }));
    await evaluate(() => { for (const animation of document.getAnimations()) animation.finish(); });
    for (const [width, height] of [[320, 640], [390, 844], [430, 932], [844, 390], [1024, 768]]) {
      await page.cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: true });
      await page.cdp('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
      await frames();
      // A desktop-to-mobile resize can start the sidebar slide transition.
      // Hit-test the settled responsive layout, rather than its moving overlay.
      await evaluate(() => { for (const animation of document.getAnimations()) animation.finish(); });
      assert.equal(await evaluate(() => matchMedia('(any-pointer: coarse)').matches), true);
      const count = await evaluate(() => document.querySelectorAll('[data-citation-key]').length);
      assert.equal(count, 19, 'fixture must include paragraph, wrapped, multiple-destination and table references');
      assert.equal(await evaluate(() => document.querySelectorAll('table [data-citation-key]').length), 6);
      // Check every occurrence and edge with the browser's real hit-test engine.
      const hitTests = await evaluate(() => [...document.querySelectorAll('[data-citation-key]')].flatMap((node, index) => {
        node.scrollIntoView({ block: 'center', inline: 'center' });
        const r = node.getBoundingClientRect(), label = node.querySelector('.chat-citation-label').getBoundingClientRect();
        return [{ x: label.left + label.width / 2, y: label.top + label.height / 2 },
          { x: r.left + 2, y: r.top + r.height / 2 }, { x: r.right - 2, y: r.top + r.height / 2 }].map(point => ({
          index, x: point.x, y: point.y, expected: node.dataset.citationKey, width: r.width, height: r.height,
          element: document.elementFromPoint(point.x, point.y)?.className,
          hit: document.elementFromPoint(point.x, point.y)?.closest('[data-citation-key]')?.dataset.citationKey }));
      }));
      for (const hit of hitTests) {
        assert.ok(hit.width >= 32 && hit.height >= 32, `${path} ${width}px target must reserve 32px`);
        assert.equal(hit.hit, hit.expected, `${path} ${width}px native hit-test mismatch: ${JSON.stringify(hit)}`);
      }
      // Native taps cover adjacent labels at every size. The 390px phone also
      // checks all first-row numbers, wrapped/table references, multiple
      // destinations and both edges. Keep this bounded for interactive browsers.
      const indexes = width === 390 ? [...new Set([0, 1, 2, 3, 4, 5, 6, 12, 13, count - 1])] : [0, 1];
      let nativeTaps = 0;
      for (const index of indexes) {
        for (const edge of width === 390 && index < 2 ? ['label', 'left', 'right'] : ['label']) {
          await evaluate(index => document.querySelectorAll('[data-citation-key]')[index].scrollIntoView({ block: 'center', inline: 'center' }), index);
          await frames();
          const geometry = await evaluate(({ index, edge }) => {
            const node = document.querySelectorAll('[data-citation-key]')[index];
            const r = node.getBoundingClientRect(), label = node.querySelector('.chat-citation-label').getBoundingClientRect();
            const x = edge === 'left' ? r.left + 2 : edge === 'right' ? r.right - 2 : label.left + label.width / 2;
            const y = edge === 'label' ? label.top + label.height / 2 : r.top + r.height / 2;
            return { x, y, width: r.width, height: r.height, expected: node.dataset.citationKey,
              hit: document.elementFromPoint(x, y)?.closest('[data-citation-key]')?.dataset.citationKey,
              urls: window.mobileFixture.citationMap[node.dataset.citationKey].sources.map(source => source.url), label: node.textContent };
          }, { index, edge });
          assert.ok(geometry.width >= 32 && geometry.height >= 32, `${path} ${width}px target ${index} must reserve 32px`);
          assert.equal(geometry.hit, geometry.expected, `${path} ${width}px ${index}/${edge} wrong native hit`);
          await tap({ x: geometry.x, y: geometry.y }); await frames();
          const opened = await evaluate(() => ({ urls: [...document.querySelectorAll('.chat-citation-pop:not([inert]) .chat-source-open')].map(a => a.href),
            title: document.querySelector('.chat-citation-pop:not([inert])')?.getAttribute('aria-label'),
            draft: document.querySelector('textarea').value }));
          assert.deepEqual(opened.urls, geometry.urls, `${path} ${width}px ${index}/${edge} wrong source card`);
          assert.equal(opened.title, `网页来源 · ${geometry.label}`);
          assert.equal(opened.draft, '保留这份草稿');
          await close();
          nativeTaps++;
        }
      }
      const knowledge = await evaluate(() => [...document.querySelectorAll('.chat-citation-knowledge')].map(mark => ({
        private: !mark.querySelector('a, [data-citation-key]') && !mark.outerHTML.includes('index:900'),
        passage: mark.querySelector('button[data-cited]')?.getAttribute('aria-haspopup'),
        numericRef: /^\d+$/u.test(mark.dataset.ref),
      })));
      assert.ok(knowledge.length > 0);
      assert.ok(knowledge.every(mark => mark.private && mark.numericRef && mark.passage === 'dialog'));
      results.push({ path, width, height, nativeTaps, hitTests: hitTests.length, exactSources: true });
      onProgress(results.at(-1));
    }
    // Short layout viewports emulate resize-on-keyboard browsers. Preserve
    // extra breathing room, input/send visibility and the final readable line.
    for (const [width, height] of [[320, 640], [390, 844], [430, 932], [390, 420]]) {
      await page.cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: true });
      await frames();
      const layout = await evaluate(() => {
        const f = window.mobileFixture;
        f.log.scrollTop = f.log.scrollHeight;
        const form = document.querySelector('#askForm').getBoundingClientRect(), send = document.querySelector('#sendButton').getBoundingClientRect();
        return { gap: innerHeight - form.bottom, top: form.top, sendBottom: send.bottom, draft: f.input.value,
          safeAreaEnabled: document.querySelector('meta[name="viewport"]').content.includes('viewport-fit=cover') };
      });
      assert.ok(layout.gap >= 31.5, `${path} ${width}x${height} bottom gap ${layout.gap}`);
      assert.ok(layout.top >= 0 && layout.sendBottom <= height - 31.5);
      assert.equal(layout.safeAreaEnabled, true); assert.equal(layout.draft, '保留这份草稿');
      await frames();
      const visibleEnd = await evaluate(() => {
        const f = window.mobileFixture; f.log.scrollTop = f.log.scrollHeight;
        const last = f.answer.lastElementChild.getBoundingClientRect(), form = document.querySelector('#askForm').getBoundingClientRect();
        return last.bottom <= form.top;
      });
      assert.equal(visibleEnd, true, `${path} last answer line obscured`);
    }
    await page.cdp('Emulation.setTouchEmulationEnabled', { enabled: false });
    await page.cdp('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
    await frames();
    const point = await evaluate(() => {
      const a = document.querySelector('[data-citation-key]'); a.scrollIntoView({ block: 'center' });
      const r = a.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, width: r.width };
    });
    assert.ok(point.width < 32, 'fine pointer retains compact markers');
    await page.cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: point.x, y: point.y }); await frames();
    assert.equal(await evaluate(() => !!document.querySelector('.chat-citation-card:not(.chat-citation-pop)')), true);
    await evaluate(() => {
      window.componentPrevented = null;
      document.addEventListener('click', event => { if (!event.target.closest('[data-citation-key]')) return;
        window.componentPrevented = event.defaultPrevented; event.preventDefault(); }, { once: true });
    });
    await page.cdp('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', clickCount: 1, x: point.x, y: point.y });
    await page.cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', clickCount: 1, x: point.x, y: point.y });
    assert.equal(await evaluate(() => window.componentPrevented), false, 'desktop single source preserves native link activation');
    await evaluate(() => window.ChatPresentation.closeCard());
    if (await evaluate(() => window.mobileFixture.website)) {
      for (const width of [320, 390, 1280]) {
        await page.cdp('Emulation.setDeviceMetricsOverride', { width, height: 850, deviceScaleFactor: 1, mobile: width < 500 });
        await page.cdp('Emulation.setTouchEmulationEnabled', { enabled: width < 500 });
        await frames();
        const positions = await evaluate(async () => {
          const models = ['DeepSeek V4.1 Flash', 'GLM 5.3'].map((name, index) => ({
            modelRef: 'synthetic-' + index, name, modes: { quick: { webSearch: true } }
          }));
          const picker = window.ChatModelPicker.create({ mount: document.querySelector('.composer-tools'),
            load: async () => ({ enabled: true, models, defaultSelection: { modelRef: models[0].modelRef, mode: 'quick' } }) });
          await picker.refresh();
          picker.button.click();
          const phone = matchMedia('(max-width: 640px), (hover: none)').matches;
          const measure = () => {
            for (const animation of picker.dialog.getAnimations()) animation.finish();
            const trigger = picker.button.getBoundingClientRect();
            const dialog = picker.dialog.getBoundingClientRect();
            const send = document.querySelector('#sendButton').getBoundingClientRect();
            const expected = Math.max(16, Math.min(trigger.right - picker.dialog.offsetWidth, innerWidth - picker.dialog.offsetWidth - 16));
            return {
              send: [send.left, send.width, send.height],
              dialogWidth: picker.dialog.offsetWidth,
              placement: phone ? dialog.left : parseFloat(picker.dialog.style.left) - expected,
              withinViewport: trigger.left >= 0 && trigger.right <= innerWidth
                && dialog.left >= 0 && dialog.right <= innerWidth,
            };
          };
          const before = measure();
          picker.dialog.querySelector('[data-model-ref="synthetic-1"]').click();
          const after = measure();
          const selected = picker.button.getAttribute('aria-label');
          picker.dialog.close();
          picker.button.remove(); picker.dialog.remove();
          return { before, after, selected };
        });
        assert.match(positions.selected, /GLM 5.3/);
        assert.equal(positions.before.withinViewport, true);
        assert.ok(positions.before.send[1] >= 44 && positions.before.send[2] >= 44);
        assert.deepEqual(positions.after, positions.before, 'model switch preserves menu placement and the send target at width ' + width);
      }
    }
  }
  await page.cdp('Emulation.setTouchEmulationEnabled', { enabled: false });
  await page.cdp('Emulation.clearDeviceMetricsOverride');
  return results;
}
