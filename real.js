/* LESS: accounts, real searches and the way to the shop. The page itself is in index.html. */
(() => {
const API = 'https://less.briefkeep-server.workers.dev/web/', L = window.LESS, { $, esc, m, toast, V } = L;
const COUNTRIES = { SK: 'Slovakia', AT: 'Austria', BE: 'Belgium', FI: 'Finland', FR: 'France', DE: 'Germany', IE: 'Ireland', IT: 'Italy', NL: 'Netherlands', PT: 'Portugal', SI: 'Slovenia', ES: 'Spain' };
const KINDS = { same: ['same', 0], better: ['better', 1], prettier: ['pretty', 2] };
const store = { get: k => { try { return localStorage.getItem(k) } catch { return null } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v) } catch {} } };
let key = store.get('less-session'), photo = null, saving = null, busy = false;

async function call(path, body, method = 'POST') {
  let reply;
  try {
    reply = await fetch(API + path, { method, headers: { 'content-type': 'application/json', ...(key && { authorization: `Bearer ${key}` }) }, ...(body && { body: JSON.stringify(body) }) });
  } catch { throw new Error('No connection to LESS. Check your internet and try again.') }
  const data = await reply.json().catch(() => ({}));
  if (reply.ok) return data;
  if (data.error?.code === 'signin') leave();
  throw Object.assign(new Error(data.error?.message || 'That did not work. Try again.'), { code: data.error?.code });
}

/* account */
const to64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const from64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
function enter(user) {
  L.user = user; $('me').textContent = user.name;
  const data = user.data; user.data = null; L.saved = null; L.set(data || {}); L.saved = save;
}
function leave() { key = null; store.set('less-session', null); L.user = null; L.saved = null; clearTimeout(saving); $('me').textContent = 'Sign in'; L.demo() }
function save(state) { clearTimeout(saving); saving = setTimeout(() => call('me', { data: state }, 'PUT').catch(e => toast(e.message)), 900) }

// Asked for before the tap, because Safari shows Face ID only right after one.
let ready = null;
const prepare = () => { ready = call('start', {}).then(r => from64(r.challenge)); ready.catch(() => {}) };

async function passkey(name) {
  if (!window.PublicKeyCredential) throw new Error('This browser has no passkeys. Open LESS in Safari or Chrome.');
  const challenge = await ready, id = location.hostname;
  let made;
  try {
    made = name
      ? await navigator.credentials.create({ publicKey: { challenge, rp: { id, name: 'LESS' }, user: { id: crypto.getRandomValues(new Uint8Array(16)), name, displayName: name }, pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], authenticatorSelection: { residentKey: 'required', userVerification: 'preferred' } } })
      : await navigator.credentials.get({ publicKey: { challenge, rpId: id, userVerification: 'preferred' } });
  } catch { throw new Error(name ? 'The account was not created. Try again.' : 'You are not signed in yet. Try again, or create an account.') }
  const r = made.response, base = { id: made.id, client: to64(r.clientDataJSON) };
  const { session, user } = await call(name ? 'signup' : 'signin', name
    ? { ...base, name, key: to64(r.getPublicKey()), alg: r.getPublicKeyAlgorithm(), device: to64(r.getAuthenticatorData()) }
    : { ...base, device: to64(r.authenticatorData), signature: to64(r.signature) });
  key = session; store.set('less-session', key); enter(user);
}

const box = document.createElement('dialog'); box.setAttribute('aria-label', 'Sign in'); document.body.append(box);
function signIn(then) {
  box.innerHTML = `<div class="sign"><h2 tabindex="-1">Your savings, your account</h2><p>No e-mail, no password. You use Face ID, a fingerprint or your device PIN.</p><p class="err" role="alert" hidden></p>
<form><label>Your name<input name="name" maxlength="30" autocomplete="nickname" required></label><button class="btn g">Create account</button></form><hr><button class="btn" data-old>I already have an account</button><button class="btn o" data-x>Not now</button>
<small>We save your name, your passkey and your savings. You can delete everything in Profile.</small></div>`;
  const err = box.querySelector('.err'), all = box.querySelectorAll('button');
  const go = async name => {
    all.forEach(b => b.disabled = true); err.hidden = true;
    try { await passkey(name); all.forEach(b => b.disabled = false); box.close(); toast(`Hi ${L.user.name}!`); then ? then() : L.route() } catch (e) { err.textContent = e.message; err.hidden = false; prepare() }
    all.forEach(b => b.disabled = false);
  };
  box.querySelector('form').onsubmit = e => { e.preventDefault(); const name = e.target.name.value.trim(); if (name) go(name) };
  box.querySelector('form').name.value = '';
  box.querySelector('[data-old]').onclick = () => go(); box.querySelector('[data-x]').onclick = () => box.close();
  prepare();
  if (!box.open) box.showModal();
}
document.addEventListener('click', e => { if (e.target.closest('[data-in]')) signIn() });
// Tapping the open tab again starts it over, and pictures a shop refuses to show stay hidden.
document.addEventListener('click', e => { const a = e.target.closest('a[href^="#"]'); if (a && location.hash.length > 1 && a.getAttribute('href') === location.hash) L.route() });
document.addEventListener('error', e => { if (e.target.tagName === 'IMG') e.target.style.visibility = 'hidden' }, true);

L.profile = () => {
  const u = L.user, S = L.get(), best = S.buys.length ? Math.max(...S.buys.map(b => b.sp - b.p)) : 0;
  V.innerHTML = `<h1 tabindex="-1">Hi ${esc(u.name)}</h1><div class="stats"><div><span class="big">${L.total()}€</span>saved</div><div><span class="big">${S.snaps}</span>snaps</div><div><span class="big">${Math.floor(best)}€</span>best saving</div></div>
<div class="plan pro" style="max-width:640px"><h3>${u.left} real search${u.left === 1 ? '' : 'es'} left ${u.per === 'day' ? 'today' : 'this month'}</h3><p>${u.code ? 'Your code is active.' : 'With a code you get 200 searches a month.'}</p><a class="btn" href="#snap">Snap a product</a></div>
${u.code ? '' : '<form class="codes"><label>I have a code<input name="code" autocomplete="off" autocapitalize="characters" spellcheck="false" required></label><button class="btn">Use code</button></form>'}
<div class="links"><button data-out>Sign out</button><button data-del>Delete my account</button></div>`;
  const form = V.querySelector('.codes');
  if (form) form.onsubmit = async e => {
    e.preventDefault(); const b = form.querySelector('button'); b.disabled = true;
    try { const { user } = await call('code', { code: form.code.value }); user.data = null; L.user = user; L.route(); toast('Your code works. 200 searches a month.') } catch (x) { toast(x.message); b.disabled = false }
  };
  V.querySelector('[data-out]').onclick = () => { leave(); L.route(); toast('You are signed out') };
  V.querySelector('[data-del]').onclick = async e => {
    const b = e.currentTarget;
    if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Tap again to delete everything for good'; return }
    try { await call('me', null, 'DELETE'); leave(); L.route(); toast('Your account and savings are deleted') } catch (x) { toast(x.message) }
  };
};

/* real search */
async function shrink(file) {
  const url = URL.createObjectURL(file), img = new Image();
  try { img.src = url; await img.decode() } catch { URL.revokeObjectURL(url); throw new Error("That file didn't open. Try a JPG or PNG.") }
  const z = Math.min(1, 1100 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.naturalWidth * z)); c.height = Math.max(1, Math.round(img.naturalHeight * z));
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
  return c.toDataURL('image/jpeg', .78);
}

L.snap = async file => {
  try { photo = await shrink(file) } catch (e) { return toast(e.message) }
  ask();
};
function ask(price = '', problem = '', name = '') {
  scrollTo(0, 0);
  const home = store.get('less-country') || (navigator.language || '').split('-')[1], land = COUNTRIES[home] ? home : 'SK';
  V.innerHTML = `<div class="bar" style="max-width:none"><button data-back>New snap</button></div><h1 tabindex="-1">What do they want for it?</h1><div class="ask"><img src="${photo}" alt="Your photo"><form>
${problem ? `<p class="err" role="alert">${esc(problem)}</p>` : ''}<label>Price in the store, €<input name="price" inputmode="decimal" autocomplete="off" placeholder="129" value="${esc(price)}" required></label>
<label>What is it? (optional)<input name="what" maxlength="80" autocomplete="off" placeholder="Brand and model" value="${esc(name)}"></label>
<label>Deliver to<select name="land">${Object.entries(COUNTRIES).map(([k, n]) => `<option value="${k}"${k === land ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
<button class="btn g">Find it for LESS</button><small>We send the photo to our server to recognise the product and don't keep it. Avoid faces in the picture.</small></form></div>`;
  V.querySelector('[data-back]').onclick = () => L.route();
  V.querySelector('form').onsubmit = e => {
    e.preventDefault(); const f = e.target, value = Math.round(parseFloat(f.price.value.replace(/[\s€]/g, '').replace(',', '.')) * 100) / 100;
    if (!(value >= 1 && value < 1e5)) return toast('Enter a price of 1€ or more');
    store.set('less-country', f.land.value);
    const go = () => search(value, f.land.value, f.what.value.trim());
    L.user ? go() : signIn(go);
  };
}

async function search(price, country, name) {
  if (busy) return; busy = true;
  scrollTo(0, 0); L.say('Searching real shops');
  V.innerHTML = `<div class="flow"><div class="prog"></div><div class="stage"><div class="card up"><div class="field"><img src="${photo}" alt="Your photo" style="padding:0;object-fit:cover"></div></div><div class="scan"><span class="big">Finding it cheaper...</span><p>Searching real shops, up to a minute</p></div></div></div>`;
  const here = V.firstChild;
  try {
    const found = await call('search', { photo: photo.split(',')[1], price, country, ...(name && { name }) });
    L.user.left = Math.max(0, L.user.left - 1); L.get().snaps++; L.keep();
    if (!here.isConnected) return;
    if (!found.item) return ask(price, "We couldn't recognise a product. Take a sharper photo of one thing, close up, or type its name.", name);
    L.item = found.item;
    const cards = offers => offers.map(o => ({ k: KINDS[o.kind][0], i: KINDS[o.kind][1], pid: 'up', n: o.title, st: o.shop, p: o.price, sp: price, img: o.image || photo, why: o.why, url: o.url, ref: o.ref, full: o.price + (o.shipping || 0),
      ship: o.shipping == null ? 'Check delivery in the shop' : o.shipping ? `+ ${m(o.shipping)} delivery` : 'Free delivery' }));
    const list = cards(found.offers);
    if (!list.length) return nothing(found.item, price, cards(found.best || []), found.checked);
    L.swipe('up', list, price);
    const line = document.createElement('p'); line.className = 'seen'; line.innerHTML = `We searched for <b>${esc(found.item)}</b>. <button>Not it?</button>`;
    line.querySelector('button').onclick = () => ask(price, '', found.item); V.append(line);
  } catch (e) { if (here.isConnected) L.user ? ask(price, e.message, name) : (ask(price, '', name), signIn(() => search(price, country, name))) } finally { busy = false }
}
function nothing(item, price, best = [], checked = 0) {
  V.innerHTML = `<div class="none"><h1 tabindex="-1">${best.length ? `${m(price)} is the cheapest we found.` : 'Nothing cheaper found.'}</h1><p class="lead">${best.length ? 'Good price, you can buy it in the store. ' : ''}We searched for ${esc(item)}${checked ? ` and checked ${checked} offer${checked === 1 ? '' : 's'}` : ''}. ${best.length ? 'The same product costs more elsewhere:' : "No offer below your price looks like yours. We don't see every shop, so the exact brand and model can still help."}</p>
${best.length ? `<ul class="rows">${best.map((o, n) => `<li><div class="th">${safe(o.img) ? `<img src="${esc(o.img)}" alt="">` : ''}</div><div><b>${esc(o.n)}</b><small>${esc(o.st)}, ${o.ship}</small></div><div class="r"><strong>${m(o.p)}</strong><small>${o.full > price ? `${m(o.full - price)} more` : 'Same price'}</small><button data-best="${n}">Open shop</button></div></li>`).join('')}</ul>` : ''}
<button class="btn g" data-again>Fix the name or price</button><button class="btn o" data-new>Snap something else</button></div>`;
  V.querySelectorAll('[data-best]').forEach(b => b.onclick = () => L.buy(best[b.dataset.best], b, true));
  V.querySelector('[data-new]').onclick = () => L.route(); V.querySelector('[data-again]').onclick = () => ask(price, '', item);
}

/* buying happens in the shop */
const safe = url => { try { return new URL(url).protocol === 'https:' ? url : null } catch { return null } };
L.buy = async (w, b, look) => {
  if (b.dataset.shop) {
    if (b.dataset.done) return; b.dataset.done = 1;
    const S = L.get(); S.buys.unshift({ k: 'up', i: 0, n: w.n, st: w.st, p: w.p, sp: w.sp, img: safe(w.img), url: w.url }); L.keep();
    if ($('tot')) $('tot').textContent = L.total() + '€';
    b.textContent = 'Added to My Savings'; return toast(`${m(w.sp - w.p)} added to your savings`);
  }
  const tab = window.open('', '_blank'); // opened right away, or the browser would block it
  if (tab) { tab.opener = null; tab.document.title = 'LESS'; tab.document.body.innerHTML = '<p style="font:700 22px sans-serif;padding:40px">Opening the shop...</p>' }
  const text = b.textContent; b.disabled = true; b.textContent = `Opening ${w.st}...`;
  let exact = !w.ref;
  if (w.ref) try { const { url } = await call('shop', { ref: w.ref, shop: w.st, price: w.p }); if (url) { w.url = url; w.ref = null; exact = true } } catch {}
  b.disabled = false;
  const url = safe(w.url);
  if (!url) { tab?.close(); b.textContent = text; return toast('This shop could not be opened. Try another card.') }
  if (tab) tab.location.replace(url); else location.assign(url);
  if (look) b.textContent = text; else { b.dataset.shop = 1; b.textContent = 'I bought it, count it' }
  toast(exact ? `Check the final price at ${w.st}` : `Google shows the product. Pick ${w.st} there.`);
};

(async () => {
  if (!key) return;
  try { enter((await call('me', null, 'GET')).user) } catch (e) { if (key) toast(e.message) }
  if (location.hash.length > 1) L.route();
})();
})();
