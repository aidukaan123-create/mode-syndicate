import { Stage } from './stage.js';
import { CONFIG, KINDS, SEXES, SIZES, COLORS, FIT } from './config.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
const money = (n) => CONFIG.currency + n.toLocaleString('en-IN');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } } };
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mixHex = (a, b, t) => { const A = hex(a), B = hex(b); return '#' + A.map((v, i) => Math.round(mix(v, B[i], t)).toString(16).padStart(2, '0')).join(''); };

const sel = { sex: 'female', kind: 'round', color: 'indigo', size: 1 };
const root = document.documentElement, story = $('.story'), canvas = $('#stage'), N = 5;
const chs = $$('.ch'), words = $$('.word span'), stills = (c, s, k, v) => `assets/stills/${s}-${k}-${c}${v === 'back' ? '-back' : ''}.webp`;

/* ---------- controls ---------- */
$('[data-dips]').innerHTML = Object.entries(COLORS).map(([k, c]) => `<label style="--c:${c.cloth}"><input type="radio" name="color" value="${k}"><span title="${c.name}"></span><b class="vh">${c.name}</b></label>`).join('');
$('[data-sizes]').innerHTML = SIZES.map((s, i) => `<label><input type="radio" name="size" value="${i}"><span>${s}</span></label>`).join('');
const dyeing = { a: sel.color, b: sel.color, t: 1 }, now = { size: sel.size / 4, polo: 0, swap: 1 };
function sync() {
  const f = $('.panel');
  for (const k of ['sex', 'kind', 'color', 'size']) f.elements[k].value = String(sel[k]);
  $('[data-colorname]').textContent = COLORS[sel.color].name;
  $('[data-fit]').textContent = `chest ${FIT[sel.sex].chest[sel.size]} cm, length ${FIT[sel.sex].length[sel.size]} cm`;
  $('[data-price]').textContent = money(CONFIG.price[sel.kind]);
  canvas.setAttribute('aria-label', `A ${sel.sex === 'male' ? 'man' : 'woman'} walking in a ${COLORS[sel.color].name} ${KINDS[sel.kind].toLowerCase()} T-shirt, size ${SIZES[sel.size]}`);
}
function choose(o) {
  if (o.color && o.color !== sel.color) { dyeing.a = dyeing.t > .5 ? dyeing.b : dyeing.a; dyeing.b = o.color; dyeing.t = 0; }
  Object.assign(sel, o); sync(); store.set('ms-look', sel);
}
$('.panel').addEventListener('change', (e) => { const { name, value } = e.target; choose({ [name]: name === 'size' ? +value : value }); });
$('.panel').addEventListener('submit', (e) => { e.preventDefault(); addToBag({ ...sel }); });

/* ---------- model turning ---------- */
let yaw = .35, yawT = .35, vel = 0, drag = null;
$$('[data-turn]').forEach((b) => b.addEventListener('click', () => { const t = +b.dataset.turn; yawT = t + Math.round((yaw - t) / 6.28318) * 6.28318; vel = 0; }));
canvas.addEventListener('pointerdown', (e) => { if (!story.classList.contains('fitting')) return; drag = e.clientX; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', (e) => { if (drag === null) return; const d = (e.clientX - drag) * .0085; drag = e.clientX; yawT -= d; vel = -d; });
for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => { if (drag !== null) yawT += vel * 9; drag = null; });

/* ---------- the scroll story ---------- */
// each key: camera azimuth, look height, distance, screen offset x/y; second set is for narrow screens
const CAM = [
  { p: 0,    az: .12,  y: 1.00, d: 5.3,  sx: .06, sy: .02,  m: { y: .98, d: 6.6, sx: 0, sy: -.05 } },
  { p: .8,   az: .55,  y: 1.47, d: 1.75, sx: .13, sy: .0,   m: { y: 1.36, d: 2.9, sx: 0, sy: -.13 } },
  { p: 1.25, az: .35,  y: 1.47, d: 1.65, sx: .13, sy: .0,   m: { y: 1.36, d: 2.8, sx: 0, sy: -.13 } },
  { p: 1.75, az: -.35, y: 1.22, d: 2.9,  sx: -.17, sy: .0,  m: { y: 1.2, d: 3.9, sx: 0, sy: -.12 } },
  { p: 2.4,  az: -2.7, y: 1.25, d: 2.9,  sx: -.17, sy: .0,  m: { y: 1.2, d: 3.9, sx: 0, sy: -.12 } },
  { p: 2.95, az: -5.95, y: 1.24, d: 2.6, sx: .14, sy: .0,   m: { y: 1.18, d: 3.7, sx: 0, sy: -.12 } },
  { p: 3.3,  az: -6.1, y: 1.24, d: 2.5,  sx: .14, sy: .0,   m: { y: 1.18, d: 3.6, sx: 0, sy: -.12 } },
  { p: 3.75, az: -6.2, y: 1.05, d: 3.7,  sx: .15, sy: .0,   m: { y: 1.05, d: 4.9, sx: .05, sy: -.13 } },
  { p: 4.35, az: -6.36, y: 1.05, d: 3.7, sx: .15, sy: .0,   m: { y: 1.05, d: 4.9, sx: .05, sy: -.13 } },
  { p: 5,    az: -6.283, y: .93, d: 5.1, sx: -.18, sy: .0,  m: { y: 1.12, d: 5.6, sx: 0, sy: -.24 } },
];
function camera(p, narrow) {
  let i = 0; while (i < CAM.length - 2 && p > CAM[i + 1].p) i++;
  const A = CAM[i], B = CAM[i + 1], t = ss(A.p, B.p, p), a = narrow ? { ...A, ...A.m } : A, b = narrow ? { ...B, ...B.m } : B, o = {};
  for (const k of ['az', 'y', 'd', 'sx', 'sy']) o[k] = mix(a[k], b[k], t); return o;
}
const DYE = ['haldi', 'rani', 'neem', 'monsoon', 'madder'];
function look(p) {
  // what the story wants the model to wear at p
  const o = { size: .25, polo: 1, swap: 0, a: 'haldi', b: 'haldi', lv: 0 };
  const w = (p - 1.5) / 1.2 * 3; // three dips during chapter two
  if (w > 0) { const i = Math.min(2, Math.floor(w)); o.a = DYE[i]; o.b = DYE[i + 1]; o.lv = clamp((w - i) * 1.35); if (w >= 3) { o.a = 'monsoon'; o.b = 'madder'; o.lv = ss(2.7, 2.95, p); } }
  o.swap = ss(2.62, 2.95, p); if (o.swap > .5) o.polo = 0;
  if (p > 3.35) { o.a = 'madder'; o.b = 'indigo'; o.lv = ss(3.4, 3.72, p); o.size = 0; o.size = p < 3.7 ? mix(.25, 0, ss(3.35, 3.65, p)) : ss(3.75, 4.35, p); }
  return o;
}

let st = null, P = 0, last = performance.now(), W = 0, H = 0, narrow = false, railLen = 0, dirty = true;
const railpin = $('.railpin'), rail = $('.rail'), railUl = $('[data-rail]');
function resize() {
  W = canvas.clientWidth; H = canvas.clientHeight; narrow = innerWidth <= 820;
  if (st) st.size(W, H, Math.min(devicePixelRatio, narrow ? 2 : 1.75));
  railLen = Math.max(0, railUl.scrollWidth - innerWidth); rail.style.height = narrow ? '' : `${railLen + innerHeight}px`;
  // fit both lines of the wordmark to the screen
  const m = parseFloat(getComputedStyle(words[0]).left);
  words.forEach((w, i) => { w.style.fontVariationSettings = '"wdth" 150'; w.style.fontSize = '100px'; w._fs = 100 * (innerWidth - 2 * m) / w.offsetWidth; });
  words[0]._fs = Math.min(words[0]._fs, H * (narrow ? .2 : .33)); words[1]._fs = Math.min(words[1]._fs, H * .36);
  words.forEach((w) => { w.style.fontSize = w._fs + 'px'; w._k = ''; }); dirty = true;
}
function theme(bg, fg, cloth) { if (theme.k === bg + fg) return; theme.k = bg + fg; root.style.setProperty('--bg', bg); root.style.setProperty('--fg', fg); root.style.setProperty('--cloth', cloth); $('meta[name=theme-color]').content = bg; }

function frame(t) {
  requestAnimationFrame(frame);
  const dt = Math.min(.05, (t - last) / 1000); last = t;
  const r = story.getBoundingClientRect(), span = r.height - innerHeight, target = clamp(-r.top / span) * (N + .35);
  P = calm.matches || Math.abs(target - P) > 1.6 ? target : P + (target - P) * (1 - Math.exp(-dt * 7)); if (Math.abs(target - P) < .0004) P = target;
  const on = r.bottom > (narrow ? 66 : 30), fit = P > 4.62;
  document.documentElement.style.setProperty('--markop', !on || (P > .45 && !narrow) ? 1 : 0);
  $('.top').classList.toggle('solid', !on && (narrow || rail.getBoundingClientRect().bottom < 60));

  // rail runs sideways while the page scrolls down
  if (!narrow) { const rr = rail.getBoundingClientRect(); if (rr.top < innerHeight && rr.bottom > 0) railUl.style.transform = `translate3d(${-clamp(-rr.top, 0, railLen)}px,0,0)`; }

  dyeing.t = clamp(dyeing.t + dt / (calm.matches ? .01 : 1.25));
  const k = 1 - Math.exp(-dt * 6);
  now.size += (sel.size / 4 - now.size) * k; const pt = sel.kind === 'polo' ? 1 : 0; now.polo += clamp(pt - now.polo, -dt * 3.2, dt * 3.2); const sw = sel.sex === 'male' ? 0 : 1; now.swap += clamp(sw - now.swap, -dt * 1.7, dt * 1.7);
  const e = dyeing.t * dyeing.t * (3 - 2 * dyeing.t);
  const L = fit ? { size: now.size, polo: now.polo, swap: ss(0, 1, now.swap), a: dyeing.a, b: dyeing.b, lv: dyeing.t >= 1 ? 1 : e } : look(P);
  const A = COLORS[L.a], B = COLORS[L.b], m = ss(.1, .9, L.lv);
  theme(mixHex(A.bg, B.bg, m), m < .5 ? A.fg : B.fg, m < .5 ? A.cloth : B.cloth);
  if (!on) return;

  story.classList.toggle('fitting', fit);
  chs.forEach((c, i) => {
    const d = P - i, o = i === N ? ss(4.68, 4.95, P) : i === 0 ? 1 - ss(.12, .38, P) : i === 2 ? Math.min(ss(-.5, -.3, d), 1 - ss(.42, .6, d)) : Math.min(ss(-.38, -.16, d), 1 - ss(.2, .42, d));
    if (c._o === o) return; c._o = o; c.style.opacity = o; c.style.visibility = o < .01 ? 'hidden' : 'visible'; c.style.pointerEvents = o > .6 ? '' : 'none';
  });
  // the wordmark is knit: it narrows as you pull away from it
  const wk = P < .7 ? P.toFixed(3) : 'off';
  if (words[0]._k !== wk) { words[0]._k = wk; const q = ss(0, .62, P); $('.word').style.opacity = 1 - ss(.42, .66, P); words.forEach((w, i) => { w.style.fontVariationSettings = `"wdth" ${(150 - 100 * q).toFixed(1)}`; w.style.transform = `translate3d(0,${(-q * (i ? 14 : 5)).toFixed(2)}vh,0) scaleY(${(1 + q * .12).toFixed(3)})`; }); }
  const dn = $('.dyename'); const nm = m < .5 ? A.name : B.name; if (dn.textContent !== nm) dn.textContent = nm;
  const si = clamp(Math.round(L.size * 4), 0, 4); if (!fit && P > 3.5) { const b = $('[data-bigsize]'); if (b.textContent !== SIZES[si]) { b.textContent = SIZES[si]; $('[data-chest]').textContent = FIT.female.chest[si]; } }

  if (!st) return;
  if (drag === null) yaw += (yawT - yaw) * k; else yaw = yawT;
  const c = camera(Math.min(P, 5), narrow), fitK = ss(4.5, 5, P);
  if (L.swap > .5 && !st.m.female) L.swap = 0;
  st.draw({ ...c, az: c.az + yaw * fitK, ...L }, calm.matches ? 0 : dt / 1.22);
}

/* ---------- rail ---------- */
const LINE = [['haldi', 'male', 'polo'], ['rani', 'female', 'round'], ['neem', 'male', 'round'], ['monsoon', 'female', 'polo'], ['madder', 'male', 'polo'], ['indigo', 'female', 'round'], ['salt', 'male', 'round'], ['kohl', 'female', 'polo']];
railUl.innerHTML = LINE.map(([c, s, k], i) => `<li><button type="button" data-i="${i}" style="--b:${COLORS[c].bg};--f:${COLORS[c].fg}"><img src="${stills(c, s, k)}" alt="" loading="lazy" width="620" height="900"><img src="${stills(c, s, k, 'back')}" alt="" loading="lazy" width="620" height="900"><strong>${COLORS[c].name}</strong><em><span>${KINDS[k]}, ${SEXES[s].toLowerCase()}</span><span>${money(CONFIG.price[k])}</span></em></button></li>`).join('');
railUl.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; const [color, sex, kind] = LINE[b.dataset.i]; choose({ color, sex, kind }); toShop(); });
railUl.addEventListener('focusin', (e) => { if (narrow) return; const b = e.target.closest('li'); if (!b || !e.target.matches(':focus-visible')) return; const x = clamp(b.offsetLeft - innerWidth / 3, 0, railLen); scrollTo({ top: rail.offsetTop + x, behavior: 'instant' }); railpin.scrollLeft = 0; });
function toShop() { scrollTo({ top: story.offsetTop + story.offsetHeight - innerHeight - 4, behavior: 'instant' }); }
document.addEventListener('click', (e) => { const a = e.target.closest('a[href="#shop"]'); if (!a) return; e.preventDefault(); toShop(); history.replaceState(null, '', '#shop'); if (a.classList.contains('skip')) $('.panel input:checked').focus({ preventScroll: true }); });

/* ---------- sizes ---------- */
function finder() {
  const sex = $('input[name=fsex]:checked').value, cm = +$('[data-chestin]').value, F = FIT[sex], b = F.body;
  $('[data-cm]').textContent = cm;
  let i = b.findIndex((x, j) => j && cm <= x) - 1; const under = cm < b[0], over = cm > b[5]; if (under) i = 0; if (over) i = 4;
  $('[data-rec]').textContent = SIZES[i];
  $('[data-recnote]').textContent = under ? 'S is our smallest and will hang loose on you.' : over ? 'XXL is our largest and will sit close on you.' : i < 4 && cm > b[i + 1] - 2 ? `You are close to ${SIZES[i + 1]}. Take that one for a looser fit.` : 'Take one size up if you like it loose.';
  $('[data-table]').innerHTML = SIZES.map((s, j) => `<tr class="${j === i ? 'on' : ''}"><th scope="row">${s}</th><td>${b[j]} to ${b[j + 1]}</td><td>${F.chest[j]}</td><td>${F.length[j]}</td></tr>`).join('');
  return { sex, size: i };
}
$('.finder').addEventListener('input', finder);
$('[data-usesize]').addEventListener('click', () => { choose(finder()); toShop(); });

/* ---------- bag ---------- */
const bagEl = $('.bag'); let bag = store.get('ms-bag', []).filter((l) => COLORS[l.color] && KINDS[l.kind] && SEXES[l.sex] && SIZES[l.size] && l.qty > 0);
const same = (a, b) => ['sex', 'kind', 'color', 'size'].every((k) => a[k] === b[k]);
function addToBag(l) { const f = bag.find((x) => same(x, l)); if (f) f.qty++; else bag.push({ ...l, qty: 1 }); drawBag(); openBag(); }
function openBag() { if (!bagEl.open) bagEl.showModal(); }
function drawBag() {
  store.set('ms-bag', bag); const n = bag.reduce((a, l) => a + l.qty, 0), tot = bag.reduce((a, l) => a + l.qty * CONFIG.price[l.kind], 0);
  $('[data-bag-count]').innerHTML = `<i style="font-style:normal;color:var(--bg)">${n}</i>`; $('.bagbtn').setAttribute('aria-label', `Open bag, ${n} item${n === 1 ? '' : 's'}`);
  $('[data-lines]').innerHTML = bag.map((l, i) => `<li><div class="pic" style="background:${COLORS[l.color].bg}"><img src="${stills(l.color, l.sex, l.kind)}" alt=""></div><div><b>${COLORS[l.color].name} ${KINDS[l.kind].toLowerCase()}</b><br>${SEXES[l.sex]}, ${SIZES[l.size]}<div class="qty"><button type="button" data-q="-1" data-l="${i}" aria-label="One fewer">−</button><span>${l.qty}</span><button type="button" data-q="1" data-l="${i}" aria-label="One more">+</button></div></div><div><b>${money(CONFIG.price[l.kind] * l.qty)}</b><br><button type="button" class="rm" data-q="0" data-l="${i}">Remove</button></div></li>`).join('');
  const text = `Hello Mode Syndicate, I would like to order:\n${bag.map((l) => `${l.qty} x ${COLORS[l.color].name} ${KINDS[l.kind].toLowerCase()}, ${SEXES[l.sex].toLowerCase()}, size ${SIZES[l.size]}`).join('\n')}\nTotal: ${money(tot)}`;
  $('[data-bagfoot]').innerHTML = !n ? '<p>Nothing in here yet.</p><button type="button" class="btn" data-close-bag>Choose a T-shirt</button>'
    : `<p class="total"><span>Total</span><span>${money(tot)}</span></p>` + (CONFIG.whatsapp ? `<a class="btn" target="_blank" rel="noopener" href="https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(text)}">Order on WhatsApp</a>` : '<p style="margin-top:1rem">Ordering opens at launch. Your bag stays saved on this device until then.</p><button type="button" class="btn" data-close-bag>Keep browsing</button>');
}
bagEl.addEventListener('click', (e) => {
  if (e.target === bagEl && e.clientX < bagEl.getBoundingClientRect().left) return bagEl.close();
  if (e.target.closest('[data-close-bag]')) { bagEl.close(); if (!bag.length) toShop(); return; }
  const b = e.target.closest('[data-q]'); if (!b) return; const i = +b.dataset.l, q = +b.dataset.q; if (!q) bag.splice(i, 1); else if ((bag[i].qty += q) < 1) bag.splice(i, 1); drawBag();
  ($(`[data-l="${i}"][data-q="${q}"]`) || $('[data-close-bag]')).focus();
});
$('[data-open-bag]').addEventListener('click', openBag);

/* ---------- start ---------- */
const saved = store.get('ms-look', null);
if (saved && COLORS[saved.color] && KINDS[saved.kind] && SEXES[saved.sex] && SIZES[saved.size]) { Object.assign(sel, saved); dyeing.a = dyeing.b = sel.color; now.size = sel.size / 4; now.polo = sel.kind === 'polo' ? 1 : 0; now.swap = sel.sex === 'male' ? 0 : 1; }
sync(); finder(); drawBag(); resize(); addEventListener('resize', resize);
document.fonts.load('850 100px Anybody').then(resize, () => {});
requestAnimationFrame(frame);
if (location.hash === '#shop') toShop();
try {
  st = new Stage(canvas); resize();
  await st.load('male', (p) => { $('[data-load]').textContent = `Getting dressed ${Math.round(p * 100)}%`; });
  story.classList.add('ready');
  st.load('female').catch(() => {});
} catch (err) {
  console.warn(err); st = null; canvas.remove(); story.classList.add('ready');
  const i = new Image(); i.src = stills('haldi', 'male', 'polo'); i.alt = 'A man in a Haldi polo T-shirt'; i.style.cssText = 'position:absolute;left:50%;bottom:0;height:86%;translate:-50% 0'; $('.floor').after(i);
}
