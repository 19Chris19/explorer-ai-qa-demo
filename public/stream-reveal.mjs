// Network text arrives in bursts. This layer shows it at a steady, adaptive pace
// while callers keep the complete received value for copying and persistence.
const EDGE = 10;

// Close or hold back Markdown that is still being written, so raw markers never flash.
export function settleTail(text) {
  const fences = text.match(/^\s{0,3}(?:`{3,}|~{3,})/gmu)?.length || 0;
  if (fences % 2) return text;
  const start = text.lastIndexOf('\n') + 1;
  let line = text.slice(start);
  // A table arrives by whole rows; half a row would reflow every column at each letter.
  const row = /^\s{0,3}\|/u;
  if (!line || row.test(line)) {
    const lines = text.slice(0, start).split('\n').slice(0, -1);
    const header = row.test(lines.at(-1) || '') && !row.test(lines.at(-2) || '');
    return text.slice(0, header ? start - lines.at(-1).length - 1 : start);
  }
  if (/^\s{0,3}(?:#{1,6}|[-*+]|\d{1,3}[.)]?|>|`{1,2}|~{1,2}|\|)\s*$/u.test(line)) return text.slice(0, start);
  const open = line.lastIndexOf('[');
  if (open >= 0 && line.length - open < 240 && !/^\[[^\]]*\](?:$|[^(]|\([^)]*\))/u.test(line.slice(open))) line = line.slice(0, open);
  if (/^\[[^\]]*\]$/u.test(line.slice(open)) && open >= 0) line = line.slice(0, open);
  line = line.replace(/(^|[^*])\*{1,2}$/u, '$1');
  const plain = line.replace(/`[^`]*`/gu, '');
  if (/`$/u.test(plain)) line = line.slice(0, -1);
  else if ((plain.match(/`/gu)?.length || 0) % 2) line += '`';
  else if ((plain.match(/\*\*/gu)?.length || 0) % 2) line = `${line.trimEnd()}**`;
  return text.slice(0, start) + line;
}

function boundary(text, length) {
  let at = Math.min(text.length, Math.max(0, Math.floor(length)));
  // Never split a pair; a pair whose second half has not arrived waits for it.
  if (at > 0 && /[\ud800-\udbff]/u.test(text[at - 1])) at += at < text.length ? 1 : -1;
  return at;
}

export function createStreamReveal(render, {
  schedule = globalThis.requestAnimationFrame.bind(globalThis), cancel = globalThis.cancelAnimationFrame.bind(globalThis),
  now = () => performance.now(), instant = () => false, held = () => false, later = globalThis.setTimeout.bind(globalThis),
} = {}) {
  let view = null, edge = 0, speed = 0, frame = null, last = 0, ending = null, disposed = false, cost = 0, painted = '';
  const text = () => view?.text || '';
  const settled = () => edge >= text().length + EDGE;
  // Only a finished answer is shown verbatim; a pause mid-marker still hides the marker.
  function paint(final = Boolean(ending)) {
    const complete = settled(), at = boundary(text(), edge);
    const started = now();
    painted = complete && final ? text() : settleTail(text().slice(0, at));
    render({ ...view, text: painted }, complete ? 0 : Math.min(EDGE, at), Math.max(0, edge - at));
    cost = cost * .8 + (now() - started) * .2;
  }
  function stop() { if (frame !== null) cancel(frame); frame = null; }
  function finish() { stop(); const done = ending; ending = null; done?.resolve(); }
  function jump(final) { edge = text().length + EDGE; speed = 0; paint(final); if (ending) finish(); }
  function step() {
    frame = null;
    if (disposed || !view) return;
    const time = now(), elapsed = Math.min(.1, (time - last) / 1000);
    // Skip frames when one render is expensive, instead of making scrolling stutter.
    if (cost > 7 && elapsed < .032 || held() && !ending) { if (held()) last = time; frame = schedule(step); return; }
    last = time;
    if (ending && time >= ending.until) { jump(); return; }
    const backlog = text().length + EDGE - edge;
    const wanted = ending ? Math.max(120, backlog / Math.max(.016, (ending.until - time - 40) / 1000)) : Math.max(28, backlog / .7);
    speed = ending ? wanted : speed + (wanted - speed) * Math.min(1, elapsed * 7);
    edge = Math.min(text().length + EDGE, edge + Math.max(speed, 24) * elapsed);
    paint();
    if (settled()) { if (ending) finish(); return; }
    frame = schedule(step);
  }
  function start() { if (frame === null && !settled()) { last = now(); frame = schedule(step); } }
  return {
    push(next) {
      if (disposed) return;
      const before = text();
      view = next;
      if (instant() || !text().startsWith(before)) { jump(instant()); return; }
      if (text() === before) { paint(); return; }
      edge = Math.min(edge, before.length + EDGE);
      start();
    },
    // Text already received before this page opened is shown at once.
    adopt(next) { view = next; jump(true); },
    finish(limit = 420) {
      if (!view || settled() || instant() || disposed) { if (view && !disposed && painted !== text()) jump(true); return Promise.resolve(); }
      // Frames pause in a background tab; completion must not wait for them.
      return new Promise(resolve => { ending = { resolve, until: now() + limit }; start(); later(() => { if (ending) jump(); }, limit + 250); });
    },
    dispose() { disposed = true; stop(); const done = ending; ending = null; done?.resolve(); },
  };
}

// A soft leading edge: the newest characters rise to full ink as the text moves on.
export function softenTail(element, count, extra = 0) {
  if (!count) return;
  const document = element.ownerDocument, walker = document.createTreeWalker(element.lastElementChild || element, 4);
  const nodes = [];
  while (walker.nextNode()) if (walker.currentNode.data.trim()) nodes.push(walker.currentNode);
  let distance = Math.floor(extra);
  for (let index = nodes.length - 1; index >= 0 && distance < count; index -= 1) {
    let node = nodes[index];
    while (node.data.length && distance < count) {
      const size = Math.min(2, node.data.length);
      const tail = node.data.length > size ? node.splitText(node.data.length - size) : node;
      const span = document.createElement('span');
      span.className = `ink ink-${Math.min(5, Math.floor(distance / 2) + 1)}`;
      tail.before(span); span.append(tail);
      distance += size;
      if (tail === node) break;
    }
  }
}
