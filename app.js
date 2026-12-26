import { CONFIG, KINDS, SEXES, SIZES, COLORS, FIT, PHOTO } from './config.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ease = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const money = (n) => CONFIG.currency + n.toLocaleString('en-IN');
const calm = matchMedia('(prefers-reduced-motion: reduce)'), narrow = matchMedia('(max-width: 820px)');
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } } };
const pic = (s, k, c) => `assets/people/${PHOTO[s][k]}-${c}.webp`;
const keys = Object.keys(COLORS), valid = (l) => l && COLORS[l.color] && KINDS[l.kind] && SEXES[l.sex] && SIZES[l.size];

/* ---------- product cards: colour and size are chosen on the shirt itself ---------- */
const cards = $$('[data-card]').map((el, n) => {
  const it = { el, sex: el.dataset.sex, kind: el.dataset.kind, color: el.dataset.color, size: 1 }, id = `c${n}`;
  el.innerHTML = `<div class="shot"></div><form><p class="line"><b>${SEXES[it.sex]}</b><span data-cname></span></p>
    <fieldset class="dots"><legend class="vh">Colour</legend>${keys.map((k) => `<label style="--c:${COLORS[k].cloth}"><input type="radio" name="${id}color" value="${k}"${k === it.color ? ' checked' : ''}><span title="${COLORS[k].name}"></span><i class="vh">${COLORS[k].name}</i></label>`).join('')}</fieldset>
    <fieldset class="pick"><legend class="vh">Size</legend>${SIZES.map((s, i) => `<label><input type="radio" name="${id}size" value="${i}"${i === it.size ? ' checked' : ''}><span>${s}</span></label>`).join('')}</fieldset>
    <button class="btn" type="submit">Add to bag</button></form>`;
  it.shot = $('.shot', el); it.form = $('form', el);
  it.set = async (o) => {
    Object.assign(it, o); $('[data-cname]', el).textContent = COLORS[it.color].name;
    $$('input', el).forEach((i) => { i.checked = i.name.endsWith('color') ? i.value === it.color : +i.value === it.size; });
    const src = pic(it.sex, it.kind, it.color); if (it.src === src) return; it.src = src;
    const im = new Image(); im.src = src; im.width = 1080; im.height = 1350; im.alt = `${it.sex === 'male' ? 'Man' : 'Woman'} wearing the ${KINDS[it.kind].toLowerCase()} in ${COLORS[it.color].name}`;
    try { await im.decode(); } catch { /* shown when it arrives */ }
    if (it.src !== src) return; const wipe = it.shot.children.length && !calm.matches; if (wipe) im.className = 'dyeing';
    it.shot.append(im); setTimeout(() => { while (it.shot.contains(im) && it.shot.firstChild !== im) it.shot.firstChild.remove(); im.className = ''; }, wipe ? 1000 : 0);
  };
  it.form.addEventListener('change', (e) => it.set(e.target.name.endsWith('color') ? { color: e.target.value } : { size: +e.target.value }));
  it.form.addEventListener('submit', (e) => { e.preventDefault(); add({ sex: it.sex, kind: it.kind, color: it.color, size: it.size }); });
  it.set({}); return it;
});
$$('[data-cost]').forEach((p) => { p.textContent = money(CONFIG.price[p.dataset.cost]); });
const toShop = () => $('#polo').scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth' });

/* ---------- hero ---------- */
const duo = $('.duo'), hero = $('.hero'), words = $$('.word span'), names = $('.names');
duo.innerHTML = keys.map((k, i) => `<img src="assets/people/duo-${k}.webp" alt="" width="1000" height="888"${i ? ' loading="eager" fetchpriority="low"' : ''}>`).join('');
names.innerHTML = keys.map((k, i) => `<li><button type="button" data-step="${i}">${COLORS[k].name}</button></li>`).join('');
const coats = $$('img', duo), tags = $$('li', names);
names.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) scrollTo({ top: hero.offsetTop + (hero.offsetHeight - innerHeight) * (+b.dataset.step ? (+b.dataset.step - .02) / 4.35 + .04 : 0), behavior: calm.matches ? 'auto' : 'smooth' }); });
function fitWords() {
  const m = parseFloat(getComputedStyle(words[0]).left), H = hero.firstElementChild.clientHeight;
  words.forEach((w) => { w.style.fontVariationSettings = '"wdth" 150'; w.style.fontSize = '100px'; const s = 100 * (innerWidth - 2 * m) / w.offsetWidth; w.style.fontSize = Math.min(s, H * (narrow.matches ? .2 : .34)) + 'px'; });
}

/* ---------- scrolling ---------- */
const closer = $('.closer'), track = $('.track'), open = $('.open'), frameEl = $('.frame'), openImg = $('img', frameEl), openword = $('.openword'), tones = $$('[data-tone]'), top_ = $('.top'); let P = 0, last = performance.now();
function frame(t) {
  requestAnimationFrame(frame); const dt = Math.min(.05, (t - last) / 1000); last = t;
  const H = innerHeight, r = hero.getBoundingClientRect();
  if (r.bottom > 0) {
    const goal = clamp(-r.top / (r.height - H)) * 4.5; P = calm.matches ? goal : P + (goal - P) * (1 - Math.exp(-dt * 8)); if (Math.abs(goal - P) < .0005) P = goal;
    const p = Math.max(0, P - .2); let on = 0;
    coats.forEach((im, i) => { if (!i) return; const v = clamp((p - (i - 1)) * 1.25); if (v > .5) on = i; const s = v <= 0 ? 'hidden' : 'visible'; im.style.visibility = s; const y = 118 * v; im.style.setProperty('--y', v >= 1 ? '200%' : `${y.toFixed(2)}%`); });
    tags.forEach((l, i) => l.classList.toggle('on', i === on));
    const k = P / 4.5; duo.style.transform = `translate3d(-50%,0,0) scale(${(1 + k * .16).toFixed(4)})`;
    words.forEach((w, i) => { w.style.fontVariationSettings = `"wdth" ${(150 - 95 * ease(0, 3.6, P)).toFixed(1)}`; });
    $('.word').classList.toggle('soft', on > 0); const f = 1 - ease(.1, .5, P); $('.intro').style.opacity = f; $('.intro').style.visibility = f < .02 ? 'hidden' : 'visible';
  }
  if (!calm.matches) cards.forEach((c, i) => {
    const b = c.el.getBoundingClientRect(); if (b.top > H * 1.2 || b.bottom < -60) return;
    const q = ease(H * 1.02, H * .42, b.top); c.shot.style.clipPath = `inset(${((1 - q) * 26).toFixed(2)}% ${((1 - q) * 9).toFixed(2)}% 0)`; c.shot.style.setProperty('--z', (1.14 - .14 * q).toFixed(4));
  });
  const cb = closer.getBoundingClientRect();
  if (!narrow.matches && cb.top < H && cb.bottom > 0) { const run = Math.max(0, track.scrollWidth - innerWidth); track.style.transform = `translate3d(${(-run * clamp(-cb.top / (cb.height - H))).toFixed(1)}px,0,0)`; }
  const ob = open.getBoundingClientRect();
  if (ob.top < H && ob.bottom > 0) {
    const q = calm.matches ? 1 : ease(-.35, .62, -ob.top / (ob.height - H)); const x = (1 - q) * (narrow.matches ? 14 : 31), y = (1 - q) * 17;
    frameEl.style.clipPath = `inset(${y.toFixed(2)}% ${x.toFixed(2)}%)`; openImg.style.transform = `scale(${(1.16 - .16 * q).toFixed(4)})`;
    const w = ease(.55, .95, q); openword.style.opacity = w; openword.style.visibility = w < .02 ? 'hidden' : 'visible';
  }
  let tone = 'light'; for (const s of tones) { const b = s.getBoundingClientRect(); if (b.top <= 34 && b.bottom > 34) tone = s.dataset.tone; }
  if (top_.dataset.on !== tone) top_.dataset.on = tone;
  top_.classList.toggle('named', r.bottom < H * .4 || P > .7); top_.classList.toggle('solid', r.bottom <= 60 && tone === 'light' && (narrow.matches || !(ob.top <= 34 && ob.bottom > 34)));
}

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
$('[data-usesize]').addEventListener('click', () => { const { sex, size } = finder(); cards.forEach((c) => { if (c.sex === sex) c.set({ size }); }); toShop(); });

/* ---------- bag ---------- */
const bagEl = $('.bag'); let bag = store.get('ms-bag', []).filter((l) => valid(l) && l.qty > 0);
const same = (a, b) => ['sex', 'kind', 'color', 'size'].every((k) => a[k] === b[k]);
function add(l) { const f = bag.find((x) => same(x, l)); if (f) f.qty++; else bag.push({ ...l, qty: 1 }); drawBag(); if (!bagEl.open) bagEl.showModal(); }
function drawBag() {
  store.set('ms-bag', bag); const n = bag.reduce((a, l) => a + l.qty, 0), tot = bag.reduce((a, l) => a + l.qty * CONFIG.price[l.kind], 0);
  $('[data-bag-count]').textContent = n; $('.bagbtn').setAttribute('aria-label', `Open bag, ${n} item${n === 1 ? '' : 's'}`);
  $('[data-lines]').innerHTML = bag.map((l, i) => `<li><img src="${pic(l.sex, l.kind, l.color)}" alt=""><div><b>${COLORS[l.color].name} ${KINDS[l.kind].toLowerCase()}</b><br>${SEXES[l.sex]}, ${SIZES[l.size]}<div class="qty"><button type="button" data-q="-1" data-l="${i}" aria-label="One fewer">−</button><span>${l.qty}</span><button type="button" data-q="1" data-l="${i}" aria-label="One more">+</button></div></div><div><b>${money(CONFIG.price[l.kind] * l.qty)}</b><br><button type="button" class="rm" data-q="0" data-l="${i}">Remove</button></div></li>`).join('');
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
$('[data-open-bag]').addEventListener('click', () => bagEl.showModal());

/* ---------- start ---------- */
finder(); drawBag(); fitWords(); addEventListener('resize', fitWords);
document.fonts.load('850 100px Anybody').then(fitWords, () => {}); requestAnimationFrame(frame);
