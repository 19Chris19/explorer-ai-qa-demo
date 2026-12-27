// An original little planet, drawn from the logo's sphere and orbit.
import { occasion, dayPart } from './greeting.mjs';

const ears = (band, pad, pads = 9) => `<g class="cp-hat"><path d="M17 45C17 4 83 4 83 45" fill="none" stroke="${band}" stroke-width="4.4"/><ellipse cx="16.5" cy="50" rx="6" ry="${pads}" fill="${pad}"/><ellipse cx="83.5" cy="50" rx="6" ry="${pads}" fill="${pad}"/></g>`;
const leaf = (fill, vein) => `<g class="cp-hat"><path d="M50 19c-2-9 4-15 14-15 1 9-4 15-14 15z" fill="${fill}"/><path d="M50 21c0-6 4-10 9-13" fill="none" stroke="${vein}" stroke-width="1.6"/></g>`;
const scarf = '<g class="cp-scarf"><path d="M25 65c11 9 38 9 50 0l2 8c-13 11-41 11-54 0z" fill="#e2455c"/><path d="M62 74l9-2 5 17-9 3z" fill="#c9354c"/><path d="M27 69c12 8 35 8 47 0" fill="none" stroke="#f8a9b4" stroke-width="1.6" stroke-dasharray="3 4"/></g>';
// Every look is drawn on the same body: a hat, something worn, or something carried.
const dress = {
  santa: scarf + '<g class="cp-hat"><path d="M29 25C34 6 55 0 71 9c6 4 9 10 10 17-5-3-8-4-12-4l2 6z" fill="#e2455c"/><path d="M26 27c13-9 32-9 46-1" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round"/><path d="M26 27c13-9 32-9 46-1" fill="none" stroke="#dbe8f6" stroke-width="1" transform="translate(0 4.5)"/><circle cx="81" cy="28" r="5.5" fill="#fff" stroke="#dbe8f6"/></g>',
  antlers: '<g class="cp-hat" fill="none" stroke="#9a6a3c" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"><path d="M37 21C33 12 27 9 24-2M30 9c-5 0-9-2-11-6M63 21c4-9 10-12 13-23M70 9c5 0 9-2 11-6"/></g><g class="cp-f" data-at="0 -8"><circle cx="50" cy="54.5" r="4.3" fill="#e2304f"/><circle cx="48.7" cy="53" r="1.2" fill="#fff"/></g>',
  party: '<g class="cp-hat"><path d="M37 24 52-2l13 25c-9-4-19-4-28 1z" fill="#f2b33d"/><path d="m43 14 16 0M48 6l8 13" stroke="#fff" stroke-width="2.4"/><circle cx="52" cy="-2" r="3.6" fill="#e2455c"/></g>',
  beanie: scarf + '<g class="cp-hat"><path d="M28 28c2-17 12-24 22-24s21 7 23 24z" fill="#1f3f96"/><path d="M27 28c14-6 32-6 47 0" fill="none" stroke="#dbe8f6" stroke-width="7" stroke-linecap="round"/><circle cx="50" cy="4" r="4.5" fill="#dbe8f6"/></g>',
  earmuffs: scarf + ears('#dbe8f6', '#ff9fb0'),
  knot: '<g class="cp-hat"><path d="M50 21c-10-11-21-9-20-1s11 7 20 1c9 6 19 7 20-1s-10-10-20 1z" fill="#e2352f"/><circle cx="50" cy="20" r="4.4" fill="#f2b33d"/></g>',
  lantern: '<g class="cp-hat"><path d="M6 80v6" stroke="#a9551b" stroke-width="1.6"/><ellipse cx="6" cy="94" rx="10" ry="8" fill="#e2352f"/><path d="M6 86v16M0 88c-3 4-3 8 0 12M12 88c3 4 3 8 0 12" fill="none" stroke="#f2b33d" stroke-width="1.3"/><path d="M6 102v7" stroke="#f2b33d" stroke-width="2.2"/></g>',
  sprout: leaf('#58b36a', '#2f7d44'),
  blossom: '<g class="cp-hat" fill="#ff9fb8"><circle cx="66" cy="14" r="5"/><circle cx="73" cy="19" r="5"/><circle cx="70" cy="27" r="5"/><circle cx="62" cy="27" r="5"/><circle cx="59" cy="19" r="5"/><circle cx="66" cy="21" r="4" fill="#ffd66b"/></g>',
  shades: '<g class="cp-f" data-at="0 3"><path d="M31 42h16c0 9-3 13-8 13s-8-4-8-13zM53 42h16c0 9-3 13-8 13s-8-4-8-13z" fill="#12295f"/><path d="M29 42.500h42" stroke="#12295f" stroke-width="3" stroke-linecap="round"/><path d="m35 45 4 6M57 45l4 6" stroke="#fff" stroke-opacity=".5" stroke-width="2" stroke-linecap="round"/></g>',
  straw: '<g class="cp-hat"><path d="M32 23C33 6 41 3 50 3s17 3 18 20z" fill="#f3cf7a"/><path d="M32 21c12-4 24-4 36 0" fill="none" stroke="#e2455c" stroke-width="5"/><ellipse cx="50" cy="25" rx="31" ry="5.5" fill="#e9bd5c"/></g>',
  maple: leaf('#e88a3a', '#a9551b'),
  beret: '<g class="cp-hat"><path d="M27 27C18 14 34 5 52 6c18 0 30 9 24 20-14-5-34-5-49 1z" fill="#b8433f"/><path d="M54 7c0-3 1-5 3-7" fill="none" stroke="#b8433f" stroke-width="3" stroke-linecap="round"/></g>',
  bunny: '<g class="cp-hat"><ellipse cx="39" cy="5" rx="6.5" ry="17" fill="#fff" stroke="#dbe8f6" transform="rotate(-9 39 5)"/><ellipse cx="61" cy="5" rx="6.5" ry="17" fill="#fff" stroke="#dbe8f6" transform="rotate(12 61 5)"/><ellipse cx="39" cy="7" rx="2.8" ry="11" fill="#ffc2cd" transform="rotate(-9 39 7)"/><ellipse cx="61" cy="7" rx="2.8" ry="11" fill="#ffc2cd" transform="rotate(12 61 7)"/></g>',
  nightcap: '<g class="cp-hat"><path d="M28 27C32 6 56-4 82 8c7 4 9 10 8 17-4-7-10-10-18-9 1 4 1 7 1 11z" fill="#5668c9"/><path d="M27 28c14-7 32-7 47 0" fill="none" stroke="#dbe2ff" stroke-width="7" stroke-linecap="round"/><circle cx="90" cy="28" r="5" fill="#dbe2ff"/><path d="m52 8 1.5 3 3 .5-2.2 2 .6 3-2.9-1.5-2.9 1.5.6-3-2.2-2 3-.5z" fill="#ffd66b"/></g>',
  camera: '<g class="cp-hat"><path d="M27 62 38 72M73 62 62 72" stroke="#a9551b" stroke-width="2.4"/><rect x="35" y="68" width="30" height="19" rx="4.5" fill="#2b3752"/><path d="M43 68l2-4h10l2 4z" fill="#2b3752"/><circle cx="50" cy="77.5" r="6.6" fill="#dbe8f6"/><circle cx="50" cy="77.5" r="4.3" fill="#1580c8"/><circle cx="48.5" cy="76" r="1.3" fill="#fff"/><circle cx="60.5" cy="72" r="1.3" fill="#e2304f"/></g>',
  headphones: ears('#2b3752', '#e2304f', 10),
  goggles: '<g class="cp-f" data-at="0 3"><path d="M17 45h66" stroke="#2b3752" stroke-width="5"/><rect x="28" y="38" width="44" height="20" rx="9" fill="#22304a"/><path d="M33 47c1-4 4-5 8-5h9" fill="none" stroke="#8fe0fb" stroke-width="2.6" stroke-linecap="round"/><circle cx="64" cy="51" r="2" fill="#35d0a0"/></g>',
};
// What it holds. `.cp-tool` moves the way the real thing would; `.cp-ink` is drawn as the pencil passes.
const page = (width, extra = '') => `<rect x="${50 - width / 2}" y="70" width="${width}" height="29" rx="3.5" fill="#fff" stroke="#bcd0e8" stroke-width="1.6"/>${extra}`;
const rows = [77, 84.5, 92];
const props = {
  glass: page(46, rows.map(y => `<path d="M33 ${y}h34" stroke="#a9bdd8" stroke-width="2.4" stroke-linecap="round"/>`).join('')) + '<g class="cp-tool"><path d="m7 7 10 11" stroke="#a9551b" stroke-width="5.5" stroke-linecap="round"/><circle r="10" fill="#dff3ff" fill-opacity=".72" stroke="#20409a" stroke-width="3.6"/><path d="M-5-3c1-3 3-4 6-4" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/></g>',
  scope: '<g class="cp-tool"><rect x="-3" y="-5" width="13" height="10" rx="3" fill="#a9551b"/><rect x="8" y="-7" width="16" height="14" rx="3" fill="#f2b33d"/><rect x="22" y="-10" width="8" height="20" rx="3" fill="#a9551b"/><path d="M26-6v7" stroke="#ffe9c2" stroke-width="2" stroke-linecap="round"/></g>',
  pencil: page(46, rows.map(y => `<path class="cp-ink" pathLength="1" stroke-dasharray="1 1" stroke-dashoffset="1" d="M32 ${y}q3-3 6 0t6 0 6 0 6 0 6 0 6 0" fill="none" stroke="#20409a" stroke-width="2.2" stroke-linecap="round"/>`).join('')) + '<g class="cp-tool"><path d="m0 0 2.4-8L20-25.600l5.6 5.600L8-2.400z" fill="#f2b33d"/><path d="m0 0 2.4-8L8-2.400z" fill="#ffe9c2"/><path d="m0 0 1-3.400L3.4-1z" fill="#12295f"/><path d="m20-25.6 3-3c2.6-2.6 8.2 3 5.6 5.600l-3 3z" fill="#ff9fb0"/></g>',
  think: '<g fill="#7fb7e8"><circle class="cp-dots" cx="80" cy="16" r="2.8"/><circle class="cp-dots" cx="90" cy="6" r="4"/><circle class="cp-dots" cx="104" cy="-5" r="5.5"/></g>',
  mug: '<g class="cp-tool"><path class="cp-steam" d="M-5-13c-4-5 4-7 0-12M5-13c-4-5 4-7 0-12" fill="none" stroke="#9fb6d4" stroke-width="2.2" stroke-linecap="round"/><path d="M10-5c10-3 10 13-1 11" fill="none" stroke="#e2455c" stroke-width="3.8"/><path d="M-12-9h24V6c0 11-24 11-24 0z" fill="#e2455c"/><ellipse cy="-9" rx="12" ry="3" fill="#7a4526"/></g>',
  gift: '<g class="cp-tool"><rect x="-17" y="-12" width="34" height="25" rx="4" fill="#e2304f"/><rect x="-20" y="-18" width="40" height="10" rx="3.5" fill="#f0607a"/><path d="M0-18v31" stroke="#ffd66b" stroke-width="6"/><path d="M0-18c-12-1-14-13-6-12 4 0 6 6 6 12 0-6 2-12 6-12 8-1 6 11-6 12z" fill="none" stroke="#ffd66b" stroke-width="3.6"/></g>',
  camera: '<g class="cp-tool"><rect x="-17" y="-10" width="34" height="22" rx="5" fill="#2b3752"/><path d="M-8-10l2.5-5h11L8-10z" fill="#2b3752"/><circle r="8" cy="1" fill="#dbe8f6"/><circle r="5.4" cy="1" fill="#1580c8"/><circle cx="-1.8" cy="-1" r="1.6" fill="#fff"/><circle cx="12" cy="-5.5" r="1.6" fill="#e2304f"/></g>',
};
const carried = { retrieving: 'glass', searching: 'scope', generating: 'pencil', composing: 'think' };
const closets = {
  christmas: ['santa', 'antlers'], newyear: ['party'], springfestival: ['knot', 'lantern'], lantern: ['lantern', 'knot'], midautumn: ['bunny'],
  winter: ['beanie', 'earmuffs'], spring: ['sprout', 'blossom'], summer: ['shades', 'straw'], autumn: ['maple', 'beret'],
};

// Today's looks: the festival first, then the hour, the season, and three it always owns.
export function wardrobe(date = new Date()) {
  const { season, festival } = occasion(date);
  return [...closets[festival] || [], ...(dayPart(date) === 'night' ? ['nightcap'] : []), ...closets[season], 'camera', 'headphones', 'goggles'];
}

// Everything drawn on the planet has a place on its sphere: longitude and latitude in degrees.
const eye = (x, at) => `<g class="cp-f" data-at="${at} 3"><g class="cp-eye"><ellipse cx="${x}" cy="48" rx="3.7" ry="4.8" fill="#12295f"/><circle cx="${x + 1.4}" cy="46.2" r="1.3" fill="#fff"/></g></g>`;
const blush = (x, at) => `<g class="cp-f" data-at="${at} -10"><circle cx="${x}" cy="56" r="3.4" fill="#ff9fb0" fill-opacity=".6"/></g>`;
const spots = [[62, 32, 5, 3.4], [118, -14, 9, 6], [176, 20, 11, 7], [236, -20, 7, 5], [292, 30, 6, 4]]
  .map(([lon, lat, rx, ry]) => `<g class="cp-f is-far" data-at="${lon} ${lat}"><ellipse rx="${rx}" ry="${ry}" fill="#0f6fb5" fill-opacity=".28"/></g>`).join('');

let sequence = 0;
export function companionMarkup({ look = '', plain = false } = {}) {
  const id = `cp${++sequence}`;
  return `<svg viewBox="-8 -8 116 116" focusable="false" aria-hidden="true">
<defs><radialGradient id="${id}" cx=".34" cy=".28" r=".85"><stop stop-color="#8fe0fb"/><stop offset=".5" stop-color="#2bb1ea"/><stop offset="1" stop-color="#1580c8"/></radialGradient></defs>
<g class="cp-turn"><g class="cp-back cp-ring"><path d="M83 26C101 17 109 17 107 24" fill="none" stroke="#20409a" stroke-width="5" stroke-linecap="round" transform="translate(-3 1)"/><circle class="cp-moon" r="4.6" fill="#e2304f"/></g>
<g class="cp-body"><circle cx="50" cy="50" r="33" fill="url(#${id})"/>${spots}<path class="cp-shine" d="M27 38c4-9 11-14 19-15" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="4" stroke-linecap="round"/>
<g class="cp-face">${blush(34, -29)}${blush(66, 29)}<g class="cp-f" data-at="0 -13"><path class="cp-smile" d="M46 56c2 3 6 3 8 0" fill="none" stroke="#12295f" stroke-width="2.4" stroke-linecap="round"/></g>${eye(41, -16)}${eye(59, 16)}</g><g class="cp-dress">${plain ? '' : dress[look] || ''}</g></g>
<g class="cp-front cp-ring"><path class="cp-grip" d="M106 20C102 42 62 74 22 86 4 91-5 86 2 76" fill="none" stroke="transparent" stroke-width="17"/><path d="M104 23C100 41 62 73 22 85 4 90-3 86 3 77 7 71 13 66 19 62" fill="none" stroke="#20409a" stroke-width="5" stroke-linecap="round"/><path d="M103 27C97 45 74 62 54 72" fill="none" stroke="#e2304f" stroke-width="2.6" stroke-linecap="round"/><circle class="cp-moon" r="4.6" fill="#e2304f"/></g><g class="cp-prop"></g></g>
</svg>`;
}

// The moon follows the drawn orbit: in front of the planet, then behind it.
function orbit(front, laps = 1) {
  const steps = 24 * laps, tilt = -33 * Math.PI / 180, frames = [];
  for (let i = 0; i <= steps; i += 1) {
    const angle = i / 24 * Math.PI * 2, x = Math.cos(angle) * 58, y = Math.sin(angle) * 17;
    const near = Math.sin(angle) >= -.02;
    frames.push({ transform: `translate(${(50 + x * Math.cos(tilt) - y * Math.sin(tilt)).toFixed(1)}px, ${(51 + x * Math.sin(tilt) + y * Math.cos(tilt)).toFixed(1)}px)`,
      opacity: near === front ? 1 : 0 });
  }
  return frames;
}

const speeds = { connecting: 2200, retrieving: 1700, searching: 1100, composing: 2600, generating: 3200, queued: 5200 };

const lines = {
  zh: { hello: ['嗨，我在听', '来啦', '今天想看哪里？'], spin: ['转一圈，看全了'], splat: ['我也是一堆高斯点'], wink: ['问吧，不用客气'], hop: ['有精神！'], photo: ['别动，咔嚓'], sip: ['喝口热的，接着聊', '休息一下眼睛'], gift: ['送你一个问题，点我拆开'], open: ['填好了，改改再发'], flick: ['嗖——', '再使点劲'], hula: ['看我转圈圈'], toss: ['光环，借我戴一下'],
    dress: ['换一身', '这件怎么样？'], dizzy: ['慢点慢点，晕了…'], drop: ['差点飞出轨道'], wake: ['没睡，没睡'], away: ['服务还没醒，稍等一下'], back: ['醒了，可以问了'],
    tips: ['拍的时候，相邻两张多重叠一点', '反光和透明的东西最难重建', '锁定曝光，颜色更稳'] },
  en: { hello: ["Hi, I'm listening", 'Here I am', 'Where to today?'], spin: ['Full orbit'], splat: ["I'm made of splats too"], wink: ['Ask away'], hop: ['Ready!'], photo: ['Hold still. Click!'], sip: ['Sip, then on we go'], gift: ['A question for you. Tap to open'], open: ['Filled in. Edit, then send'], flick: ['Whoosh', 'Harder!'], hula: ['Hula time'], toss: ['Borrowing the halo'],
    dress: ['New look', 'How about this?'], dizzy: ['Slow down… dizzy'], drop: ['Nearly left orbit'], wake: ['Not asleep. Promise'], away: ['The service is still asleep'], back: ['Awake. Ask away'],
    tips: ['Overlap neighbouring shots generously', 'Shiny and clear things are the hardest', 'Lock exposure for steadier colour'] },
};
const tricks = ['splat', 'dress', 'photo', 'gift', 'sip', 'toss', 'hula', 'spin', 'wink', 'hop', 'tips'];
const ringTricks = ['flick', 'hula', 'toss'];
const lengths = { toss: 1900, hula: 1800, wave: 900, hop: 620, spin: 900, wink: 1100, dizzy: 1700, dress: 520 };

const rad = Math.PI / 180;
const wave = (t, speed) => Math.sin(t * speed);
const glide = value => value * value * (3 - 2 * value);
// Each performance maps time to a pose: turn (y), nod (p), tilt (r), shift (dx, dy), and where the tool is.
const acts = {
  connecting: t => ({ y: .34 * wave(t, 2), p: -.08, dy: -1.6 * Math.abs(wave(t, 3)) }),
  queued: t => ({ y: .3 * wave(t, .7), p: .06, r: 3 * wave(t, .7) }),
  // Reads line by line: a steady sweep, then a quick return to the next line.
  retrieving: t => { const u = t / 1.5 % 1, x = u < .8 ? glide(u / .8) * 2 - 1 : 1 - glide((u - .8) / .2) * 2, row = Math.floor(t / 1.5) % 3;
    return { y: .44 * x, p: .34 + row * .05, tool: [50 + x * 14, rows[row] - 1, x * 6] }; },
  // Looks along the horizon; the telescope swings round with the head.
  searching: t => { const y = .85 * wave(t, .95) + .1 * wave(t, 2.7);
    return { y, p: -.14, r: 5 * y, tool: [50 + 33 * Math.sin(y + (y < 0 ? -.28 : .28)), 47, -10 - 4 * wave(t, 1.9), Math.tanh(y * 7) || .01] }; },
  composing: t => ({ y: .4 * wave(t, 1.1), p: -.3, r: 8 * wave(t, 1.1), dots: t }),
  // The tip follows the handwriting it leaves behind, lifts at the end of a line, and turns the page.
  generating: t => { const line = t / 1.15 % 3.6, row = Math.min(2, Math.floor(line)), u = Math.min(1, (line - row) / .84), up = line > 2.84 || line - row > .84;
    return { y: -.24 + u * .5, p: .42, r: 2 * wave(t, 2.2), ink: line > 3.3 ? 0 : row + u,
      tool: [32 + u * 36, rows[row] + (up ? -5 : 1.5 * wave(t, 34)), up ? -6 : 5 * wave(t, 17)] }; },
  sip: t => { const lift = glide(Math.max(0, Math.min(1, t / .5, (2.5 - t) / .5)));
    return { p: .1 - .34 * lift, r: -5 * lift, tool: [26 + 21 * lift, 84 - 17 * lift, 34 * lift], shut: t > .7 && t < 2 }; },
  photo: t => { const lift = glide(Math.min(1, t / .32)), kick = t > .52 && t < .8 ? 1 : 0;
    return { y: .1, p: -.05, r: -7 * lift, dy: kick * 2, tool: [50, 84 - 33 * lift + kick * 2, -5 * kick] }; },
  gift: t => ({ y: .2 * wave(t, 1.6), p: .12, tool: [50, 86 - 3 * Math.abs(wave(t, 3.2)), t % 1.8 < .5 ? 7 * wave(t, 30) : 0] }),
};
acts.pencil = acts.generating;

export function createCompanion(document, { plain = false, reduced = () => false, now = () => new Date(), locale = () => 'zh', random = Math.random, onGift = null } = {}) {
  const view = document.defaultView;
  const element = document.createElement(plain ? 'span' : 'button');
  element.className = `companion${plain ? ' is-mark' : ''}`;
  if (plain) element.setAttribute('aria-hidden', 'true'); else element.type = 'button';
  element.dataset.state = 'idle';
  const looks = plain ? [''] : wardrobe(now());
  let worn = 0, orbiting = [], timer = 0;
  element.innerHTML = companionMarkup({ look: looks[0], plain });
  const part = name => element.querySelector(name);
  let features = [], act = null, actAt = 0, actEnds = 0, frame = 0, last = 0, turnAt = 0, stroke = 0, clock = 0;
  const pose = { y: 0, p: 0, r: 0, dx: 0, dy: 0 }, speed = { y: 0, p: 0, r: 0, dx: 0, dy: 0 }, gaze = { y: 0, p: 0, r: 0 };
  function measure() {
    features = [...element.querySelectorAll('.cp-f')].map(node => { const [lon, lat] = node.dataset.at.split(' ').map(value => value * rad), far = node.classList.contains('is-far');
      return { node, lon, lat, x: far ? 0 : 50 + 33 * Math.sin(lon) * Math.cos(lat), y: far ? 0 : 50 - 33 * Math.sin(lat), wide: far ? 1 : Math.cos(lon) }; });
  }
  function draw(turn = 0, now = {}) {
    for (const { node, lon, lat, x, y, wide } of features) {
      const side = Math.cos(lon + pose.y + turn), high = lat - pose.p * .8;
      node.setAttribute('opacity', side > .06 ? Math.min(1, side * 4).toFixed(2) : 0);
      if (side > .06) node.setAttribute('transform', `translate(${(50 + 33 * Math.sin(lon + pose.y + turn) * Math.cos(high)).toFixed(2)} ${(50 - 33 * Math.sin(high)).toFixed(2)}) scale(${(side / wide).toFixed(3)} 1) translate(${-x} ${-y})`);
    }
    const lean = Math.sin(pose.y + turn);
    for (const hat of element.querySelectorAll('.cp-hat')) hat.setAttribute('transform', `translate(${(lean * 3.5).toFixed(2)} ${(pose.p * 3).toFixed(2)}) rotate(${(lean * 5).toFixed(2)} 50 40)`);
    part('.cp-shine').setAttribute('transform', `translate(${(-lean * 2).toFixed(2)} 0)`);
    part('.cp-turn').setAttribute('transform', `translate(${pose.dx.toFixed(2)} ${pose.dy.toFixed(2)}) rotate(${pose.r.toFixed(2)} 50 84)`);
    const tool = part('.cp-tool');
    if (tool && now.tool) tool.setAttribute('transform', `translate(${now.tool[0].toFixed(2)} ${now.tool[1].toFixed(2)}) scale(${(now.tool[3] ?? 1).toFixed(3)} 1) rotate(${now.tool[2].toFixed(2)})`);
    if (now.ink !== undefined) element.querySelectorAll('.cp-ink').forEach((line, row) => line.setAttribute('stroke-dashoffset', (1 - Math.max(0, Math.min(1, now.ink - row))).toFixed(3)));
    if (now.dots !== undefined) element.querySelectorAll('.cp-dots').forEach((dot, index) => dot.setAttribute('opacity', (.3 + .7 * Math.max(0, wave(now.dots - index * .28, 3.4))).toFixed(2)));
    element.classList.toggle('is-shut', Boolean(now.shut));
  }
  // One loop, awake only while something is moving. A spring joins poses, so a change never snaps.
  function step(time) {
    frame = 0;
    const passed = Math.min(.05, (time - last) / 1000 || .016); last = time;
    if (act && actEnds && time > actEnds) perform();
    // While the visitor pauses, the pencil pauses too.
    if (act !== acts.pencil || !writing || time < stroke) clock += passed;
    const now = act ? act(clock) : {}, goal = { ...gaze, dx: 0, dy: 0, ...now };
    let restless = Boolean(act), turn = 0;
    for (const key of Object.keys(pose)) {
      speed[key] += ((goal[key] || 0) - pose[key]) * 130 * passed - speed[key] * 16 * passed;
      pose[key] += speed[key] * passed;
      if (Math.abs(speed[key]) > .004 || Math.abs((goal[key] || 0) - pose[key]) > .004) restless = true;
    }
    if (turnAt) { const u = Math.min(1, (time - turnAt) / 1150); turn = glide(u) * Math.PI * 2; if (u < 1) restless = true; else turnAt = 0; }
    draw(turn, now);
    if (restless) run();
  }
  function run() { if (!frame && view?.requestAnimationFrame) { frame = view.requestAnimationFrame(step); } }
  function perform(name = '', time = 0) {
    const next = acts[name] || (writing ? acts.pencil : acts[element.dataset.state]) || null;
    if (!acts[name]) actEnds = 0;
    if (next !== act || acts[name]) { act = next; clock = 0; }
    if (!animates()) { draw(0, act ? act(.9) : {}); return; }
    actAt = view.performance.now(); if (time) actEnds = actAt + time;
    run();
  }
  measure();
  const animates = () => !reduced() && typeof element.animate === 'function';
  const stop = () => { for (const motion of orbiting) motion.cancel(); orbiting = []; };
  let held = '', writing = false, putAway = 0;
  // What it carries follows the real phase; a trick may borrow its hand for a moment.
  function hold(name = '', time = 0) {
    const next = name || (writing ? 'pencil' : carried[element.dataset.state]) || '', slot = element.querySelector('.cp-prop');
    view?.clearTimeout(putAway);
    if (time) putAway = view.setTimeout(() => hold(), time);
    if (next === held) return;
    held = next; slot.innerHTML = props[next] || '';
    perform(time ? { mug: 'sip', camera: 'photo', gift: 'gift' }[name] : '', time);
    if (next && animates()) slot.animate([{ opacity: 0, transform: 'translate(0, 12px) scale(.5)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.3,1.5,.5,1)' });
  }
  function setState(state) {
    if (element.dataset.state === state) return;
    element.dataset.state = state; hold(); perform();
    const duration = speeds[state];
    if (!duration || !animates()) { stop(); return; }
    // Changing pace keeps the moon where it is, so phases flow into each other.
    if (orbiting.length) { for (const motion of orbiting) motion.updatePlaybackRate?.(speeds.connecting / duration); return; }
    orbiting = [...element.querySelectorAll('.cp-moon')].map((moon, index) => {
      const motion = moon.animate(orbit(index === 1), { duration: speeds.connecting, iterations: Infinity });
      motion.updatePlaybackRate?.(speeds.connecting / duration);
      return motion;
    });
  }
  function look(x = 0, y = 0, tilt = 0) {
    gaze.y = Math.max(-1, Math.min(1, x)) * .72; gaze.p = Math.max(-1, Math.min(1, y)) * .45; gaze.r = tilt;
    if (animates()) run();
  }
  function play(name) {
    view.clearTimeout(timer);
    element.dataset.play = '';
    void element.offsetWidth;
    element.dataset.play = name;
    timer = view.setTimeout(() => { element.dataset.play = ''; }, lengths[name] || 900);
  }
  const base = { element, setState, look, play, destroy() { stop(); if (frame) view?.cancelAnimationFrame(frame); view?.clearTimeout(timer); view?.clearTimeout(putAway); element.remove(); } };
  draw();
  if (plain) return base;

  // Everything below is the home companion: it talks, plays, naps and changes clothes.
  const bubble = document.createElement('span');
  bubble.className = 'companion-says'; bubble.setAttribute('role', 'status'); bubble.hidden = true;
  let hush = 0, taps = [], deck = [], spun = 0, away = false, nap = 0, drag = null, dragged = false;
  function say(kind) {
    const pool = lines[locale() === 'en' ? 'en' : 'zh'][kind];
    bubble.textContent = pool[Math.floor(random() * pool.length)];
    bubble.hidden = false;
    if (animates()) bubble.animate([{ opacity: 0, transform: 'translateY(6px) scale(.9)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.22,1,.36,1)' });
    view.clearTimeout(hush); hush = view.setTimeout(() => { bubble.hidden = true; }, 2600);
  }
  function wear(step = 1) {
    worn = (worn + step) % looks.length;
    const next = document.createElement('span');
    next.innerHTML = companionMarkup({ look: looks[worn] });
    element.querySelector('.cp-dress').replaceWith(next.querySelector('.cp-dress'));
    measure(); draw(); play('dress');
  }
  // It comes apart into splats and settles back: the one trick only this planet can do.
  function splat() {
    if (!animates()) return;
    const size = element.offsetWidth, colours = ['#8fe0fb', '#2bb1ea', '#1580c8', '#20409a', '#e2304f'];
    element.firstElementChild.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(1.12)', offset: .14 }, { opacity: 0, transform: 'scale(.9)', offset: .74 }, { opacity: 1, transform: 'none' }], { duration: 1500, easing: 'ease' });
    for (let index = 0; index < 44; index += 1) {
      const dot = document.createElement('i'), angle = random() * Math.PI * 2, reach = Math.sqrt(random()) * size * .3;
      const x = size / 2 + Math.cos(angle) * reach, y = size / 2 + Math.sin(angle) * reach, away = 1.6 + random() * 1.5, turn = random() * 180;
      dot.className = 'cp-dot'; dot.style.background = colours[index % 9 === 8 ? 4 : index % 4];
      const place = (scale, grow) => `translate(${(size / 2 + (x - size / 2) * scale).toFixed(1)}px, ${(size / 2 + (y - size / 2) * scale).toFixed(1)}px) rotate(${turn}deg) scale(${grow}, ${(grow * .62).toFixed(2)})`;
      element.append(dot);
      const motion = dot.animate([{ opacity: 0, transform: place(1, .5) }, { opacity: .95, transform: place(1.05, 1.1), offset: .12 },
        { opacity: .8, transform: place(away, .8 + random()), offset: .46 }, { opacity: .9, transform: place(1, 1.1), offset: .8 }, { opacity: 0, transform: place(.9, .7) }],
      { duration: 1500, easing: 'cubic-bezier(.4,0,.2,1)' });
      motion.onfinish = motion.oncancel = () => dot.remove();
    }
  }
  // A flicked ring races, then coasts to a stop.
  function flick() {
    if (!animates()) return;
    play('flick');
    element.querySelectorAll('.cp-moon').forEach((moon, index) => moon.animate(orbit(index === 1, 6), { duration: 2600, easing: 'cubic-bezier(.12,.62,.25,1)' }));
  }
  function photo() {
    hold('camera', 1600);
    if (!animates()) return;
    const flash = document.createElement('i'); flash.className = 'cp-flash'; element.append(flash);
    const motion = flash.animate([{ opacity: 0, transform: 'scale(.2)' }, { opacity: .95, transform: 'scale(1)', offset: .3 }, { opacity: 0, transform: 'scale(1.7)' }], { delay: 500, duration: 460, easing: 'ease-out', fill: 'backwards' });
    motion.onfinish = motion.oncancel = () => flash.remove();
  }
  function write(on) { stroke = (view.performance?.now() || 0) + 700; if (writing !== on) { writing = on; hold(); perform(); } else if (on) run(); }
  // Left alone, it still has a life: glances about, tilts its head, wanders along the edge and comes back.
  let restless = 0;
  function stroll() {
    if (typeof element.animate !== 'function') return;
    const reach = -(50 + random() * 70), hops = 6, frames = [];
    for (let index = 0; index <= hops * 2; index += 1) {
      const there = index <= hops ? index / hops : 2 - index / hops;
      frames.push({ translate: `${(reach * there).toFixed(1)}px ${index % 2 ? -7 : 0}px`, easing: 'ease-in-out' });
    }
    look(-.95, .1); view.setTimeout(() => look(.95, .1), 1300); view.setTimeout(() => look(), 2650);
    element.animate(frames, { duration: 2600 });
  }
  function idle() {
    view.clearTimeout(restless);
    restless = view.setTimeout(() => {
      if (animates() && !document.hidden && element.isConnected && element.offsetWidth && !act && !drag && !away && !element.dataset.mood && !element.dataset.play) {
        const pick = random();
        if (pick < .18) stroll();
        else {
          look(...(pick < .4 ? [-.9, -.1, -5] : pick < .62 ? [.9, -.1, 5] : pick < .8 ? [.25, -.9, 0] : [-.3, .2, 11]));
          view.setTimeout(() => { if (!act) look(); }, 900 + random() * 700);
        }
      }
      idle();
    }, 2600 + random() * 3600);
  }
  function rest() { view.clearTimeout(nap); if (!away) nap = view.setTimeout(() => { if (!document.hidden) element.dataset.mood = 'asleep'; rest(); }, 40000); }
  function wake() { rest(); if (away || element.dataset.mood !== 'asleep') return false; element.dataset.mood = ''; return true; }
  // The service's real state decides whether it can be woken.
  function setAvailable(ready) {
    if (away === !ready) return;
    away = !ready;
    element.dataset.mood = away ? 'asleep' : '';
    rest();
    if (!away) { play('hop'); say('back'); }
  }
  function tap(at = Date.now(), ring = false) {
    if (away) { say('away'); return 'away'; }
    // Opening the gift only fills in a question; sending stays with the visitor.
    if (held === 'gift') { hold(); play('hop'); if (onGift?.() !== false) say('open'); return 'open'; }
    if (wake()) { play('hop'); say('wake'); return 'wake'; }
    taps = [...taps.filter(time => at - time < 1800), at];
    if (taps.length >= 5) { taps = []; play('dizzy'); say('dizzy'); return 'dizzy'; }
    if (ring) { const trick = ringTricks[spun++ % ringTricks.length]; if (trick === 'flick') flick(); else play(trick); say(trick); return trick; }
    if (!element.dataset.met) { element.dataset.met = 'yes'; play('wave'); say('hello'); return 'hello'; }
    if (!deck.length) deck = tricks.filter(name => name !== 'gift' || onGift).map(name => [random(), name]).sort((a, b) => a[0] - b[0]).map(item => item[1]);
    const trick = deck.shift();
    if (trick === 'splat') splat(); else if (trick === 'dress') wear(); else if (trick === 'photo') photo();
    else if (trick === 'spin' && animates()) { turnAt = view.performance.now(); run(); }
    else if (trick === 'sip') hold('mug', 2700); else if (trick === 'gift') hold('gift', 6000); else play(trick === 'tips' ? 'wave' : trick);
    say(trick);
    return trick;
  }
  element.addEventListener('click', event => { if (dragged) { dragged = false; return; } tap(Date.now(), Boolean(event.target.closest?.('.cp-ring'))); });
  // Pick it up and it stretches after the finger, then springs back to its perch.
  element.addEventListener('pointerdown', event => { dragged = false; drag = { x: event.clientX, y: event.clientY }; });
  element.addEventListener('pointermove', event => {
    if (!drag || away) return;
    const x = event.clientX - drag.x, y = event.clientY - drag.y, far = Math.hypot(x, y);
    if (!dragged && far < 8) return;
    if (!dragged) { dragged = true; element.setPointerCapture?.(event.pointerId); }
    const pull = 90 * (1 - Math.exp(-far / 130)) / far;
    drag.to = `translate(${(x * pull).toFixed(1)}px, ${(y * pull).toFixed(1)}px) rotate(${(x * pull / 6).toFixed(1)}deg)`;
    element.style.transform = drag.to; element.style.animation = 'none';
  });
  const release = () => {
    if (drag?.to) {
      element.style.transform = ''; element.style.animation = '';
      if (animates()) element.animate([{ transform: drag.to }, { transform: 'none' }], { duration: 900, easing: view.CSS?.supports?.('transition-timing-function', 'linear(0, 1)') ? 'linear(0, .5 9%, 1.12 20%, 1.2 27%, 1 40%, .94 48%, 1 62%, 1.02 72%, 1)' : 'cubic-bezier(.22,1,.36,1)' });
      say('drop');
    }
    drag = null;
  };
  element.addEventListener('pointerup', release); element.addEventListener('pointercancel', release);
  rest(); idle();
  return { ...base, bubble, write, holding: () => held, tap, wake, setAvailable,
    destroy() { view.clearTimeout(restless); view.clearTimeout(hush); view.clearTimeout(nap); bubble.remove(); base.destroy(); } };
}
