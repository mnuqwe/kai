// Kai v7 (log out, profile, account delete, leave/remove with both link sides). v6: ONE app for the Android APK and the web (iPhone). Language > role > register > homes (helper) or home (owner).
// Everything on screen goes through t(): one language at a time. Motion: see app.css (official M3 web curves).
(function () {
'use strict';
var L = KHLogic, I = KaiI18n, KC = KaiCloud, $ = function (s, r) { return (r || document).querySelector(s); };
var SKEY = 'kai.v6';
var SITE = 'https://mnuqwe.github.io/kai/';
var QP = function (k, d) { var m = new RegExp('[?&]' + k + '=(\\d+)').exec(location.search); return m ? m[1] : d; };
var EMU = { auth: 'http://' + '127.0.0.1:' + QP('au', '9199'), firestore: 'http://' + '127.0.0.1:' + QP('fs', '8189') }; // local emulator, test only (localhost + ?emu=1)
var QS = function (k, d) { var m = new RegExp('[?&]' + k + '=([a-z0-9-]+)').exec(location.search); return m ? m[1] : d; }; // emulator test account id
var LOCALHOST = /^(127\.0\.0\.1|localhost)$/.test(location.hostname);

// ---------- saved state ----------
// S: {lang, role, me:{name,house,phone,photo}, cfg, homes:[{homeId,projectId,apiKey,emulator,houseNo,ownerName,ownerPhoto,role}],
//     owner:{homeId, config, helpers:{code:{name,phone,role}}, seenTs}, pj}
var S = readS();
function readS() {
  try { var o = JSON.parse(localStorage.getItem(SKEY) || 'null'); if (o && typeof o === 'object') return o; } catch (e) { /* start fresh */ }
  return { lang: null, role: null, me: { name: '', house: '', phone: '', photo: '' }, cfg: null, homes: [], owner: { homeId: null, config: null, helpers: {}, seenTs: 0 } };
}
function save() { try { localStorage.setItem(SKEY, JSON.stringify(S)); } catch (e) { toast('Storage is full'); } }
if (!S.me) S.me = { name: '', house: '', phone: '', photo: '' };
if (!S.owner) S.owner = { homeId: null, config: null, helpers: {}, seenTs: 0 };
if (!S.homes) S.homes = [];
I.setLang(S.lang || 'en');
function t(k, v) { return I.t(k, v); }
function nm(o) { return L.nm(o, I.lang()); }

// ---------- small helpers ----------
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
var ICONS = {
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3.2 3.2 3.2 14.8 0 18M12 3c-3.2 3.2-3.2 14.8 0 18"/>',
  back: '<path d="M15 5l-7 7 7 7"/>', check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', chev: '<path d="M9 5l7 7-7 7"/>',
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  pot: '<path d="M4 10h16v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z"/><path d="M2 10h20M9 6.5c0-1 .8-1.5 1.5-2.5M13 6.5c0-1 .8-1.5 1.5-2.5"/>',
  broom: '<path d="M14 3l-4 9M6 12h8l2 9H4z"/><path d="M8 16v5M12 16v5"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M17 5a3.5 3.5 0 0 1 0 7M18.5 14.5c2 .7 3 2.6 3 5.5"/>',
  basket: '<path d="M3 10h18l-2 9a2 2 0 0 1-2 1.6H7A2 2 0 0 1 5 19z"/><path d="M8 10l3-6M16 10l-3-6"/>',
  inbox: '<path d="M3 13h5l1.5 3h5L16 13h5"/><path d="M5.5 5h13L21 13v6H3v-6z"/>',
  dish: '<path d="M3 14h18a9 9 0 0 1-18 0z"/><path d="M12 4v4M8 5.5l1 2.5M16 5.5l-1 2.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', send: '<path d="M21 3L10 14M21 3l-7 18-4-7-7-4z"/>',
  speak: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>',
  play: '<path d="M8 5.5v13l11-6.5z"/>', pencil: '<path d="M4 20l1-5L16 4l4 4L9 19z"/>', trash: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>',
  person: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"/>', camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'
};
function ic(n) { return '<svg class="i" viewBox="0 0 24 24" aria-hidden="true">' + (ICONS[n] || '') + '</svg>'; }
var tt; function toast(m) { var el = $('#toast'); el.textContent = m; el.classList.add('on'); clearTimeout(tt); tt = setTimeout(function () { el.classList.remove('on'); }, 2600); }
function today() { return L.dateKey(new Date()); }
function buzz() { try { navigator.vibrate && navigator.vibrate(10); } catch (e) { /* no vibration */ } }
function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
// A data fetch never just flickers: the wait indicator shows for at least `ms`.
function minShow(p, ms) { var t0 = Date.now(); return Promise.resolve(p).then(function (v) { return sleep(Math.max(0, (ms || 650) - (Date.now() - t0))).then(function () { return v; }); }, function (e) { return sleep(Math.max(0, (ms || 650) - (Date.now() - t0))).then(function () { throw e; }); }); }
function waitHtml(txt) { return '<div class="wait" role="status"><span class="kai-load lg" aria-hidden="true"></span><div>' + esc(txt || t('loading')) + '</div></div>'; }
function skelHtml(kind, n) { var h = ''; for (var i = 0; i < n; i++) h += '<div class="skel ' + kind + '" data-s></div>'; return h; }
function initial(n) { return esc(Array.from(String(n || '?').trim() || '?')[0].toUpperCase()); }
function avatar(photo, name, cls) { return '<span class="av ' + (cls || '') + '">' + (photo ? '<img alt="" src="' + esc(photo) + '">' : initial(name)) + '</span>'; }
function safePhoto(p) { return typeof p === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/.test(p) && p.length < 30000 ? p : ''; }

// Old Android phones may lack newer emoji; show a coloured letter instead of an empty box.
var emojiCache = {}, ctx2d = null;
function emojiOK(e) {
  if (!e) return false; if (emojiCache[e] !== undefined) return emojiCache[e];
  try {
    if (!ctx2d) { var c = document.createElement('canvas'); c.width = c.height = 24; ctx2d = c.getContext('2d'); ctx2d.font = '20px sans-serif'; ctx2d.textBaseline = 'top'; }
    var draw = function (x) { ctx2d.clearRect(0, 0, 24, 24); ctx2d.fillText(x, 0, 0); return ctx2d.getImageData(0, 0, 24, 24).data.join(','); };
    var got = draw(e); emojiCache[e] = got !== draw('\uFFFF') && /[1-9]/.test(got);
  } catch (err) { emojiCache[e] = true; }
  return emojiCache[e];
}
var COLORS = ['#2C6648', '#8A5A2B', '#5B4F96', '#A33F38', '#33507A', '#6F6A1F'];
function pic(o) {
  var im = /^img:([a-z0-9-]+)$/.exec(o.emoji || ''); if (im) return '<img src="' + im[1] + '.svg" alt="">';
  if (emojiOK(o.emoji)) return esc(o.emoji);
  var h = 0, id = o.id || nm(o) || '?'; for (var i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return '<span class="fb" style="background:' + COLORS[Math.abs(h) % COLORS.length] + '">' + initial(nm(o)) + '</span>';
}
function plate(o) { return '<span class="plate" aria-hidden="true">' + pic(o) + '</span>'; }
function fmtQty(q, u) { return L.fmtNum(q) + ' ' + t('u_' + u); }

// ---------- voice: speaks in the chosen language where a voice exists ----------
function canSpeak() {
  if (window.KaiAndroid && KaiAndroid.hasVoice) { try { return !!KaiAndroid.hasVoice(I.VOICE[I.lang()]); } catch (e) { return false; } }
  if (!window.speechSynthesis) return false;
  var vs = speechSynthesis.getVoices(); if (!vs.length) return true; // not loaded yet: assume yes
  var p = I.lang(); return vs.some(function (v) { return v.lang && v.lang.toLowerCase().indexOf(p) === 0; });
}
function speak(text) {
  var tag = I.VOICE[I.lang()];
  if (window.KaiAndroid && KaiAndroid.speak) { try { KaiAndroid.speak(text, tag); } catch (e) { /* no speech */ } return; }
  if (!window.speechSynthesis) return;
  try {
    speechSynthesis.cancel(); var u = new SpeechSynthesisUtterance(text); u.lang = tag; u.rate = 0.9;
    var v = speechSynthesis.getVoices().filter(function (x) { return x.lang && x.lang.toLowerCase().indexOf(I.lang()) === 0; })[0]; if (v) u.voice = v;
    speechSynthesis.speak(u);
  } catch (e) { /* no speech */ }
}

// ---------- cloud config and clients ----------
function cfg() {
  if (LOCALHOST && /[?&]emu=1/.test(location.search)) return { projectId: 'demo-kai', apiKey: 'demo-api-key-not-secret', emulator: true };
  if (S.cfg) return S.cfg;
  if (window.KAI_FIREBASE && window.KAI_FIREBASE.apiKey) return { projectId: KAI_FIREBASE.projectId, apiKey: KAI_FIREBASE.apiKey, googleClientId: KAI_FIREBASE.googleClientId, emulator: false };
  var h = S.homes[S.homes.length - 1]; return h ? { projectId: h.projectId, apiKey: h.apiKey, emulator: !!h.emulator } : null;
}
var oc = null; // owner client
function ownerClient() {
  var c = cfg(); if (!c) return null;
  if (!oc || oc._pid !== c.projectId) { oc = KC.Client({ projectId: c.projectId, apiKey: c.apiKey, emulator: c.emulator ? EMU : null, storage: localStorage, storageKey: 'kai.owner.auth.' + c.projectId, owner: true, requestUri: location.protocol === 'file:' ? SITE : location.origin + location.pathname }); oc._pid = c.projectId; }
  return oc;
}
var hcs = {};
function helperClient(h) {
  var k = h.projectId + (h.emulator ? 'e' : '');
  if (!hcs[k]) hcs[k] = KC.Client({ projectId: h.projectId, apiKey: h.apiKey, emulator: h.emulator ? EMU : null, storage: localStorage });
  return hcs[k];
}

// ---------- screens: swap with motion ----------
var R = { name: null, p: {} }, stack = [], V = {}, busyNav = false;
function setBar(v) {
  $('#title').textContent = v.title || '';
  var b = $('#back'); b.hidden = !(v.back && stack.length); if (!b.innerHTML) b.innerHTML = ic('back');
  var g = $('#globe'); if (!g.innerHTML) g.innerHTML = ic('globe'); g.hidden = !!v.noGlobe;
  var me = $('#me'); if (!me.innerHTML) me.innerHTML = ic('person'); me.hidden = !v.me; me.setAttribute('aria-label', t('profile'));
  g.setAttribute('aria-label', t('language')); b.setAttribute('aria-label', t('back'));
}
function stagger(root) {
  var n = 0; root.querySelectorAll('[data-s]').forEach(function (el) { el.style.setProperty('--i', Math.min(n++, 10)); });
  root.classList.add('stag');
}
function swap(html, dir) {
  var stage = $('#stage'), old = stage.querySelector('.scr.cur');
  var d = dir === 'f' || dir === 'b' ? dir : 'n';
  var nu = document.createElement('div'); nu.className = 'scr cur in-' + d; nu.innerHTML = html; stage.appendChild(nu); stagger(nu);
  if (old) {
    old.classList.remove('cur', 'in-f', 'in-b', 'in-n', 'stag'); old.classList.add('out-' + d); old.setAttribute('aria-hidden', 'true');
    var kill = function () { if (old.parentNode) old.parentNode.removeChild(old); };
    old.addEventListener('animationend', kill); setTimeout(kill, 600);
  }
  // after the entrance, stop re-running it when the content is refreshed
  setTimeout(function () { nu.classList.remove('stag'); nu.querySelectorAll('[data-s]').forEach(function (e) { e.style.animation = 'none'; }); }, 1100);
  return nu;
}
function setDock(html, animate) {
  var d = $('#dock'); if (d.innerHTML === html) return;
  d.innerHTML = html; if (animate) { var a = d.querySelector('.act'); if (a) { a.classList.add('in'); } }
}
function render(dir) {
  var v = V[R.name](R.p || {}); setBar(v);
  var nu = swap(v.html, dir || 'n'); setDock(v.dock || '', true);
  if (v.after) v.after(nu);
  document.documentElement.lang = I.lang();
}
// Update the current screen in place (data arrived, a switch moved): no entrance animation.
function refresh() {
  var cur = $('#stage .scr.cur'); if (!cur || !V[R.name]) return;
  var a = document.activeElement; if (a && /INPUT|TEXTAREA/.test(a.tagName) && cur.contains(a)) return;
  var v = V[R.name](R.p || {}); setBar(v); var top = cur.scrollTop;
  cur.classList.remove('stag'); cur.innerHTML = v.html; cur.querySelectorAll('[data-s]').forEach(function (e) { e.style.animation = 'none'; });
  cur.scrollTop = top; setDock(v.dock || '', false); if (v.after) v.after(cur);
}
function nav(name, p, dir) { stack.push({ name: R.name, p: R.p }); R = { name: name, p: p || {} }; render(dir || 'f'); }
function root(name, p, dir) { stack = []; R = { name: name, p: p || {} }; render(dir || 'n'); }
function back() { var s = stack.pop(); if (!s) return false; R = { name: s.name, p: s.p }; render('b'); return true; }
function tab(name) { if (R.p.tab === name) return; R.p = Object.assign({}, R.p, { tab: name }); render('n'); }
window.kaiBack = function () { if ($('#sheet').classList.contains('on')) { closeSheet(); return true; } return back(); };

// ---------- bottom sheet ----------
function openSheet(html) { var s = $('#sheet'); $('#pane').innerHTML = '<div class="grab"></div>' + html; s.classList.add('on'); void s.offsetWidth; s.classList.add('show'); }
function closeSheet() { var s = $('#sheet'); s.classList.remove('show'); setTimeout(function () { if (!s.classList.contains('show')) s.classList.remove('on'); }, 360); }
function langSheet() {
  var h = '<h3>' + esc(t('language')) + '</h3><div class="choices">';
  L.LANGS.forEach(function (l) { h += '<button class="choice' + (I.lang() === l ? ' on' : '') + '" data-a="set-lang" data-v="' + l + '">' + esc(I.NAMES[l]) + '<span class="tick">' + ic('check') + '</span></button>'; });
  h += '</div>' + (S.role ? '<button class="btn text" data-a="start-over" style="margin-top:14px">' + esc(t('start_over')) + '</button>' : '');
  openSheet(h);
}
// A question in the bottom sheet (calmer than the browser's confirm box, and it keeps the motion). Resolves true / false.
var askDone = null;
function ask(title, body, okLabel, danger) {
  if (askDone) askDone(false);
  openSheet('<h3>' + esc(title) + '</h3>' + (body ? '<p class="lead" style="margin:0 0 18px">' + esc(body) + '</p>' : '') +
    '<div class="row2"><button class="btn" data-a="ask-no">' + esc(t('cancel')) + '</button><button class="btn ' + (danger ? 'danger' : 'primary') + '" data-a="ask-ok" id="askok">' + esc(okLabel) + '</button></div>');
  return new Promise(function (res) { askDone = res; });
}
function askAnswer(v) { var f = askDone; askDone = null; closeSheet(); if (f) f(v); }
function setLang(l) { S.lang = l; I.setLang(l); save(); document.documentElement.lang = l; }

// ---------- onboarding ----------
V.lang = function () {
  var h = '<h2 class="big" data-s>' + esc(t('choose_lang')) + '</h2><div class="choices" style="margin-top:20px">';
  L.LANGS.forEach(function (l) { h += '<button class="choice' + (S.lang === l ? ' on' : '') + '" data-s data-a="pick-lang" data-v="' + l + '">' + esc(I.NAMES[l]) + '<span class="tick">' + ic('check') + '</span></button>'; });
  return { title: '', back: false, noGlobe: true, html: h + '</div>' };
};
var ROLE_ICON = { owner: 'home', cook: 'pot', maid: 'broom', both: 'users' };
V.role = function () {
  var h = '<h2 class="big" data-s>' + esc(t('who')) + '</h2><div class="choices two" style="margin-top:20px">';
  ['owner', 'cook', 'maid', 'both'].forEach(function (r) { h += '<button class="choice' + (S.role === r ? ' on' : '') + '" data-s data-a="pick-role" data-v="' + r + '"><span class="rolei">' + ic(ROLE_ICON[r]) + '</span>' + esc(t('role_' + r)) + '<span class="tick">' + ic('check') + '</span></button>'; });
  return { title: '', back: true, html: h + '</div>' };
};
var gisLoaded = false;
function googleBlock() {
  var c = cfg(), cl = c && ownerClient();
  if (cl && cl.signedIn()) return '<div class="card pad" data-s style="display:flex;align-items:center;gap:12px"><span class="rolei" style="width:44px;height:44px">' + ic('check') + '</span><b style="font:600 16px/1.4 var(--kai-font)">' + esc(t('google_in', { email: cl.email() || 'Google' })) + '</b></div>';
  if (!c) return '<div class="card pad cap" data-s>' + esc(t('no_cloud')) + '</div>';
  if (c.emulator) return '<button class="btn tonal" data-s data-a="test-signin" id="testsignin" style="margin-bottom:16px">' + esc(t('test_signin')) + '</button>';
  if (!c.googleClientId) return '<div class="card pad cap" data-s>' + esc(t('google_need')) + '</div>';
  return '<div id="gbtn" data-s style="display:flex;justify-content:center;min-height:48px;margin-bottom:16px"></div>';
}
function loadGoogle() {
  var c = cfg(); if (!c || !c.googleClientId || c.emulator) return;
  function draw() { try { google.accounts.id.initialize({ client_id: c.googleClientId, callback: function (r) { googleDone(r.credential); }, ux_mode: 'popup' }); var el = $('#gbtn'); if (el) google.accounts.id.renderButton(el, { theme: matchMedia('(prefers-color-scheme: dark)').matches ? 'filled_black' : 'outline', size: 'large', shape: 'pill', text: 'continue_with', locale: I.lang() }); } catch (e) { toast(t('err_net')); } }
  if (gisLoaded && window.google) return draw();
  var sc = document.createElement('script'); sc.src = 'https://accounts.google.com/gsi/client'; sc.async = true; sc.onload = function () { gisLoaded = true; draw(); }; sc.onerror = function () { toast(t('err_net')); }; document.head.appendChild(sc);
}
function googleDone(tok) { ownerSignedIn(ownerClient().signInWithGoogle(tok)); }
// After Google sign-in: a pending account delete finishes; a home this Google account already owns comes back
// (new phone, or after Log out). Otherwise the owner goes on with registration.
function ownerSignedIn(p) {
  var cl = ownerClient();
  return p.then(function () {
    if (localStorage.getItem('kaiDeletePending')) return cl.deleteAccount().then(function () { localStorage.removeItem('kaiDeletePending'); toast(t('deleted')); resetAll(); return 'gone'; });
    return cl.myHomes().then(function (ls) {
      var mine = ls.filter(function (x) { return x.role === 'owner'; })[0]; if (!mine) return null;
      return cl.getHome(mine._id).then(function (hm) {
        if (!hm) return null;
        S.owner.homeId = mine._id; S.owner.config = hm.config; S.me.name = hm.ownerName; S.me.house = hm.houseNo; S.me.phone = hm.ownerPhone || ''; S.me.photo = safePhoto(hm.ownerPhoto); save();
        return 'back';
      });
    });
  }).then(function (r) {
    if (r === 'gone') return;
    if (r === 'back') { toast(t('welcome_back')); root('owner', { tab: 'orders' }, 'f'); startOwnerSync(); return; }
    refresh();
  }, function (e) { toast(e.message); });
}
function field(id, label, val, ph, type, note) {
  return '<label class="field" data-s><span>' + esc(label) + '</span><input id="' + id + '" type="' + (type || 'text') + '" value="' + esc(val || '') + '" placeholder="' + esc(ph || '') + '" autocomplete="off" maxlength="60">' + (note ? '<small>' + esc(note) + '</small>' : '') + '</label>';
}
V.reg = function () {
  var owner = S.role === 'owner', h = '<h2 class="big" data-s>' + esc(t('your_details')) + '</h2><p class="lead" data-s>' + esc(t('role_' + S.role)) + '</p>';
  if (owner) h += googleBlock();
  h += '<label class="photo" data-s>' + '<span id="phav">' + avatar(S.me.photo, S.me.name, 'xl') + '</span><span><b style="font:600 17px/1.4 var(--kai-font);display:block">' + esc(S.me.photo ? t('change_photo') : t('add_photo')) + '</b><span class="cap">' + esc(t('optional')) + '</span></span><input type="file" accept="image/*" id="photo"></label>';
  h += field('f-name', t('f_name'), S.me.name, '', 'text');
  if (owner) h += field('f-house', t('f_house'), S.me.house, t('ph_house'), 'text') + field('f-wa', t('f_wa') + (cfg() ? ' (' + t('optional') + ')' : ''), S.me.phone, '', 'tel', cfg() ? '' : t('wa_note'));
  else h += field('f-phone', t('f_phone') + ' (' + t('optional') + ')', S.me.phone, '', 'tel', t('phone_note'));
  h += '<div id="regerr" class="err" role="alert"></div>';
  return { title: '', back: true, html: h, dock: '<div class="act"><button class="btn primary" data-a="reg-go" id="reggo">' + esc(t('cont')) + '</button></div>', after: function () { if (owner) loadGoogle(); } };
};
// photo: resized to a small JPEG so it fits in the home document
function readPhoto(file) {
  return new Promise(function (res, rej) {
    var fr = new FileReader(); fr.onerror = function () { rej(new Error('read')); };
    fr.onload = function () {
      var img = new Image(); img.onerror = function () { rej(new Error('image')); };
      img.onload = function () {
        var s = 144, c = document.createElement('canvas'); c.width = c.height = s; var x = c.getContext('2d');
        var m = Math.min(img.width, img.height), sx = (img.width - m) / 2, sy = (img.height - m) / 2; x.drawImage(img, sx, sy, m, m, 0, 0, s, s);
        var q = 0.72, out = c.toDataURL('image/jpeg', q); while (out.length > 24000 && q > 0.3) { q -= 0.1; out = c.toDataURL('image/jpeg', q); }
        out.length > 24000 ? rej(new Error('big')) : res(out);
      };
      img.src = fr.result;
    };
    fr.readAsDataURL(file);
  });
}
function regGo(btn) {
  var name = ($('#f-name').value || '').trim(), err = $('#regerr');
  S.me.name = name;
  if (S.role === 'owner') { S.me.house = ($('#f-house').value || '').trim(); S.me.phone = ($('#f-wa').value || '').trim(); } else S.me.phone = ($('#f-phone').value || '').trim();
  if (!name) { err.textContent = t('name_needed'); return; }
  if (S.role === 'owner' && !S.me.house) { err.textContent = t('house_needed'); return; }
  if (S.role === 'owner' && !cfg() && !S.me.phone) { err.textContent = t('owner_wa_needed'); return; }
  err.textContent = ''; save();
  if (S.role !== 'owner') { root('homes', {}, 'f'); consumePj(); return; }
  var cl = ownerClient();
  if (cl && !cl.signedIn()) { err.textContent = t('google_need'); return; }
  if (cl && !S.owner.homeId) {
    if (!S.owner.config) S.owner.config = defaultConfig();
    var p = minShow(cl.createHome({ ownerName: S.me.name, houseNo: S.me.house, ownerPhone: S.me.phone.slice(0, 20), ownerPhoto: S.me.photo, config: S.owner.config }), 700).then(function (id) { S.owner.homeId = id; save(); cl.saveProfile({ name: S.me.name, lang: I.lang(), kind: 'owner' }).catch(function () { /* optional */ }); });
    KaiUI.busy(btn, p, 600).then(function () { root('owner', { tab: 'orders' }, 'f'); startOwnerSync(); }, function (e) { err.textContent = e.message; });
    return;
  }
  if (!S.owner.config) S.owner.config = defaultConfig();
  save(); root('owner', { tab: 'orders' }, 'f'); startOwnerSync();
}
function defaultConfig() { var d = L.defaultData(); return { items: d.items, dishes: d.dishes, groups: d.groups, sections: d.sections, plan: d.plan, settings: { maxOrder: d.settings.maxOrder, maxWeek: d.settings.maxWeek } }; }

// ---------- helper: list of homes ----------
V.homes = function () {
  var h = '';
  if (!S.homes.length) {
    h = '<div class="empty" data-s><span class="shape">' + ic('home') + '</span><b>' + esc(t('homes_empty')) + '</b><span class="cap" style="max-width:260px">' + esc(t('homes_empty_sub')) + '</span></div>';
  } else {
    h = '<div class="cards">' + S.homes.map(function (x) {
      return '<button class="hcard" data-s data-a="open-home" data-v="' + esc(x.homeId) + '">' + avatar(safePhoto(x.ownerPhoto), x.ownerName) +
        '<span><b>' + esc(x.ownerName || '') + '</b><span class="s">' + esc(x.houseNo || '') + '</span></span><span class="go">' + ic('chev') + '</span></button>';
    }).join('') + '</div>';
  }
  return { title: t('homes'), back: false, me: true, html: h, dock: '<div class="act"><button class="btn primary" data-a="join-open">' + ic('plus') + esc(t('add_home')) + '</button></div>' };
};
var pj = null; // pending join {code, cfg, peek, msg, bad}
V.join = function () {
  var h = '<h2 class="big" data-s>' + esc(t('join_title')) + '</h2><p class="lead" data-s>' + esc(t('join_hint')) + '</p>';
  if (pj && pj.peek) {
    var p = pj.peek;
    h += '<div class="card pad" data-s style="display:flex;align-items:center;gap:14px">' + avatar('', p.ownerName) + '<span><b style="font:700 20px/1.4 var(--kai-font);display:block">' + esc(p.ownerName || '') + '</b><span class="cap">' + esc(p.houseNo || '') + '</span></span></div>' +
      '<p class="lead" data-s style="margin-top:16px;text-align:center">' + esc(t('join_ask')) + '</p><div class="row2" data-s><button class="btn" data-a="join-no">' + esc(t('join_no')) + '</button><button class="btn primary" data-a="join-yes" id="jyes">' + esc(t('join_yes')) + '</button></div>';
  } else {
    h += '<label class="field" data-s><input id="jcode" maxlength="80" autocomplete="off" autocapitalize="characters" placeholder="ABC234" value="' + esc(pj && pj.code || '') + '" style="font:700 30px/1.4 var(--kai-font);letter-spacing:.2em;text-align:center;text-transform:uppercase"></label>';
  }
  if (pj && pj.msg) h += '<div class="' + (pj.bad ? 'err' : 'cap') + '" role="alert" style="text-align:center">' + esc(pj.msg) + '</div>';
  return { title: '', back: true, html: h, dock: pj && pj.peek ? '' : '<div class="act"><button class="btn primary" data-a="join-go" id="jgo">' + esc(t('join_btn')) + '</button></div>' };
};
function joinErr(e) {
  var m = String(e && e.message || e);
  if (/not found/i.test(m)) return t('err_notfound'); if (/used/i.test(m)) return t('err_used'); if (/expired/i.test(m)) return t('err_expired');
  if (/fetch|network|Failed/i.test(m)) return t('err_net'); return t('err_generic');
}
function startJoin(text) {
  if (/[#?&]l=/.test(text)) {
    try { var u = L.unpackHome(text.split(/[#?&]l=/)[1].replace(/[&#].*$/, '')); pj = { local: u, peek: { ownerName: u.ownerName, houseNo: u.houseNo }, msg: '' }; } catch (e) { pj = { msg: t('err_link'), bad: true }; }
    return refresh();
  }
  var j = KC.parseJoin(text);
  if (!j.code) { pj = { msg: t('err_code'), bad: true }; return refresh(); }
  var c = cfg();
  if (!j.projectId) { if (!c) { pj = { code: j.code, msg: t('err_first'), bad: true }; return refresh(); } j.projectId = c.projectId; j.apiKey = c.apiKey; j.emulator = !!c.emulator; }
  pj = { code: j.code, cfg: { projectId: j.projectId, apiKey: j.apiKey, emulator: !!j.emulator }, msg: t('loading') };
  refresh();
  minShow(helperClient(pj.cfg).peekCode(j.code), 700).then(function (p) {
    if (!p) throw new Error('not found'); if (p.used) throw new Error('used'); if (p.expiresAt && p.expiresAt.getTime() < Date.now()) throw new Error('expired');
    pj.peek = p; pj.msg = ''; refresh();
  }).catch(function (e) { pj = { code: j.code, msg: joinErr(e), bad: true }; refresh(); });
}
function confirmJoin(btn) {
  var q = pj; if (!q || !q.peek) return;
  if (q.local) {
    var u = q.local, entry = { homeId: 'local_' + KC.makeId(10), local: true, houseNo: u.houseNo, ownerName: u.ownerName, ownerPhone: u.ownerPhone, ownerPhoto: '', role: u.role, config: u.config };
    S.homes.push(entry); save(); pj = null;
    KaiUI.busy(btn, Promise.resolve(), 500).then(function () { stack = []; R = { name: 'homes', p: {} }; render('b'); });
    return;
  }
  var hc = helperClient(q.cfg), p = minShow(hc.join(q.code, S.me.name), 700);
  KaiUI.busy(btn, p, 600).then(function (r) {
    var entry = { homeId: r.homeId, houseNo: r.home.houseNo, ownerName: r.home.ownerName, ownerPhoto: safePhoto(r.home.ownerPhoto), role: r.role || 'both', projectId: q.cfg.projectId, apiKey: q.cfg.apiKey, emulator: !!q.cfg.emulator };
    S.homes = S.homes.filter(function (x) { return x.homeId !== r.homeId; }).concat([entry]); save(); pj = null;
    hc.saveProfile({ name: S.me.name, lang: I.lang(), kind: 'helper' }).catch(function () { /* optional */ });
    stack = []; R = { name: 'homes', p: {} }; render('b');
  }, function (e) { pj = { code: q.code, msg: joinErr(e), bad: true }; refresh(); });
}
function refreshHomes() { // owner photo and house can change; keep the cards fresh (silent). v7: a home the owner removed me from goes away.
  var byP = {}; cloudHomes().forEach(function (x) { var k = x.projectId + (x.emulator ? 'e' : ''); (byP[k] = byP[k] || []).push(x); });
  Object.keys(byP).forEach(function (k) {
    var c = helperClient(byP[k][0]);
    c.myHomes().then(function (ls) {
      var ids = {}; ls.forEach(function (l) { ids[l._id] = 1; });
      byP[k].filter(function (x) { return !ids[x.homeId]; }).forEach(function (x) {
        c.getHome(x.homeId).then(function (d) { if (!d) throw { denied: true }; }).catch(function (e) { if (e && e.denied) { forgetHome(x.homeId); toast(t('err_removed')); if (R.name === 'homes' || R.name === 'profile') refresh(); } });
      });
    }).catch(function () { /* offline */ });
  });
  S.homes.filter(function (x) { return !x.local; }).forEach(function (x) { helperClient(x).getHome(x.homeId).then(function (d) { if (!d) return; var ph = safePhoto(d.ownerPhoto); if (d.houseNo !== x.houseNo || d.ownerName !== x.ownerName || ph !== x.ownerPhoto) { x.houseNo = d.houseNo; x.ownerName = d.ownerName; x.ownerPhoto = ph; save(); if (R.name === 'homes') refresh(); } }).catch(function () { /* offline: keep what we have */ }); });
}

// ---------- helper: inside one home ----------
var HH = null, HD = null, HS = null, HO = { items: {} }, HORD = [], hOnline = null, hSynced = false, hSyncing = null, hMsg = '';
function hkey(id) { return 'kai.v6.h.' + id; }
function loadHome(h) {
  HH = h; HO = { items: {} }; HORD = []; hOnline = null; hSynced = false; hMsg = '';
  if (h.local) { HD = homeToData(h.config); HS = L.freshState(); hSynced = true; try { var lo = JSON.parse(localStorage.getItem(hkey(h.homeId))); if (lo && lo.state) HS = L.normState(lo.state); } catch (e) { /* fresh */ } return; }
  try { var o = JSON.parse(localStorage.getItem(hkey(h.homeId))); if (o && o.config) { HD = homeToData(o.config); HS = L.normState(o.state); HO = o.outbox || { items: {} }; hSynced = true; HORD = o.orders || []; return; } } catch (e) { /* cache reset */ }
  HD = null; HS = L.freshState();
}
function saveHome() { if (HH) try { localStorage.setItem(hkey(HH.homeId), JSON.stringify({ config: HH.local ? null : HD && HD._cfg, state: HS, outbox: HO, orders: HORD })); } catch (e) { /* full */ } }
function homeToData(c) {
  var d = L.validateData({ version: 3, homeId: HH.homeId, groups: c.groups, sections: c.sections, items: c.items, dishes: c.dishes, plan: c.plan, settings: c.settings || {} });
  d._cfg = c; return d;
}
function hRole() { return HH ? HH.role || 'both' : 'both'; }
function hTabs() { var r = hRole(), a = []; if (L.roleMenu(r)) a.push('today'); if (L.roleSees(r, 'kitchen')) a.push('kitchen'); if (r !== 'cook') a.push('cleaning'); return a; }
var TAB_ICON = { today: 'pot', kitchen: 'basket', cleaning: 'broom' }, TAB_KEY = { today: 'tab_today', kitchen: 'tab_kitchen', cleaning: 'tab_cleaning' };
function navHtml(tabs, cur, badges) {
  if (tabs.length < 2) return '';
  return '<nav class="nav">' + tabs.map(function (x) { return '<button data-a="tab" data-v="' + x + '" class="' + (x === cur ? 'on' : '') + '" aria-current="' + (x === cur) + '">' + ic(TAB_ICON[x] || x) + esc(t(TAB_KEY[x])) + (badges && badges[x] ? '<span class="badge">' + badges[x] + '</span>' : '') + '</button>'; }).join('') + '</nav>';
}
function pendingLines() { return HD ? L.buildOrder(HD, HS, L.onTheWay(HORD)).lines.filter(function (l) { var it = L.byId(HD.items, l.id); return it && L.roleSees(hRole(), L.sectionOf(HD, it)); }) : []; }
function bhejoHtml(n) { return n ? '<div class="act"><button class="btn primary" data-a="bhejo" id="bhejo">' + ic('send') + '<span>' + esc(t('send_n', { n: n })) + '</span></button></div>' : ''; }
V.hhome = function (p) {
  var h = '', tabs = hTabs(), cur = tabs.indexOf(p.tab) >= 0 ? p.tab : tabs[0];
  var title = HH.houseNo || HH.ownerName || '';
  if (!HD) return { title: title, back: true, html: skelHtml('m', 2) + skelHtml('t', 1), dock: '' };
  if (cur === 'today') {
    var k = today(), now = L.mealNow(new Date()), any = false;
    L.MEALS.forEach(function (m) {
      var d = L.dishFor(HD, HS, k, m), link = d ? L.cleanRecipeLink(d.recipe) : '';
      h += '<div class="meal' + (m === now ? ' now' : '') + '" data-s><div class="m">' + esc(t(m)) + (m === now ? '<span class="nowtag">' + esc(t('now')) + '</span>' : '') + '</div>';
      if (d) { any = true; h += '<div class="dish">' + plate(d) + '<div class="name">' + esc(nm(d)) + '</div></div>' + '<div class="row2">' + (canSpeak() ? '<button class="btn tonal" data-a="say" data-v="' + m + '">' + ic('speak') + esc(t('listen')) + '</button>' : '') + (link ? '<button class="btn primary" data-a="recipe" data-v="' + esc(d.id) + '">' + ic('play') + esc(t('recipe')) + '</button>' : '') + '</div>'; }
      else h += '<div class="dish"><span class="plate" style="width:96px;height:96px;font-size:44px" aria-hidden="true">🍽️</span><div class="cap" style="max-width:240px">' + esc(t('no_dish')) + '</div></div>';
      h += '</div>';
    });
    saveHome();
    return { title: title, back: true, me: true, html: h, dock: navHtml(tabs, cur) };
  }
  var sec = cur === 'kitchen' ? 'kitchen' : 'home', items = L.shownItems(HD, hRole(), sec), way = L.onTheWay(HORD);
  h = '<div class="hint" data-s>' + ic('check') + esc(t('tap_hint')) + '</div>';
  if (!items.length) h += hSynced ? '<div class="empty" data-s><span class="shape">' + ic(TAB_ICON[cur]) + '</span><b>' + esc(t('wait_items')) + '</b></div>' : skelHtml('t', 3);
  HD.groups.forEach(function (g) {
    var its = items.filter(function (it) { return it.group === g.id; }); if (!its.length) return;
    h += '<div class="grp" data-s>' + esc(nm(g)) + '</div><div class="grid">';
    its.forEach(function (it) {
      var on = !!HS.need[it.id], w = on && way[it.id];
      h += '<button class="tile' + (w ? ' way' : '') + '" data-s data-a="item" data-v="' + esc(it.id) + '" aria-pressed="' + on + '">' + (w ? '' : '<span class="ck">' + ic('check') + '</span>') + plate(it) + '<span class="n">' + esc(nm(it)) + '</span>' + (w ? '<span class="wy">' + esc(t('on_way')) + '</span>' : '') + '</button>';
    });
    h += '</div>';
  });
  var n = pendingLines().length;
  return { title: title, back: true, me: true, html: h, dock: bhejoHtml(n) + navHtml(tabs, cur) };
};
function openHome(id) {
  var h = S.homes.filter(function (x) { return x.homeId === id; })[0]; if (!h) return;
  loadHome(h); stack.push({ name: 'homes', p: {} }); R = { name: 'hhome', p: { tab: hTabs()[0] } }; render('f'); syncHome();
}
function pushOutbox(c) {
  var snap = JSON.parse(JSON.stringify(HO.items)), bySec = {};
  Object.keys(snap).forEach(function (id) { var it = L.byId(HD.items, id); var sc = it ? L.sectionOf(HD, it) : 'kitchen'; (bySec[sc] = bySec[sc] || {})[id] = snap[id]; });
  var p = Promise.resolve();
  Object.keys(bySec).forEach(function (sc) { p = p.then(function () { return c.setItems(HH.homeId, sc, bySec[sc]).catch(function (e) { if (!e.denied) throw e; }); }).then(function () { Object.keys(bySec[sc]).forEach(function (id) { if (HO.items[id] === snap[id]) delete HO.items[id]; }); }); });
  return p;
}
function syncHome() {
  var h = HH; if (!h || h.local) return Promise.resolve();
  if (hSyncing) return hSyncing.then(function () { return h === HH ? syncHome() : null; });
  var c = helperClient(h), first = !hSynced;
  KaiUI.strip($('#prog'), true);
  var work = (HD ? pushOutbox(c) : Promise.resolve()).then(function () {
    var secs = HD ? L.sectionsFor(HD, hRole()).map(function (x) { return x.id; }) : ['kitchen', 'home'];
    return Promise.all([c.getHome(h.homeId), Promise.all(secs.map(function (sc) { return c.getStatus(h.homeId, sc); })), c.listOrders(h.homeId, Date.now() - 21 * 864e5)]);
  }).then(function (r) {
    if (h !== HH) return;
    if (!r[0]) { hOnline = false; hMsg = t('err_removed'); return; }
    HD = homeToData(r[0].config); h.houseNo = r[0].houseNo; h.ownerName = r[0].ownerName; h.ownerPhoto = safePhoto(r[0].ownerPhoto); save();
    var m = {}; r[1].forEach(function (sd) { Object.keys(sd.items || {}).forEach(function (id) { m[id] = sd.items[id]; }); });
    Object.keys(HO.items).forEach(function (id) { if (HO.items[id]) m[id] = HO.items[id]; else delete m[id]; });
    L.applyStatusMap(HS, m);
    HORD = r[2].map(function (o) { return { _id: o._id, status: o.status, lines: (o.lines || []).map(function (l) { return { id: l.id }; }) }; });
    hOnline = true; hSynced = true; hMsg = ''; saveHome();
  }).catch(function (e) {
    hOnline = false; if (e && e.denied && h === HH) hMsg = t('err_removed');
  });
  hSyncing = (first ? minShow(work, 700) : work).then(function () { hSyncing = null; KaiUI.strip($('#prog'), false); if (h === HH && R.name === 'hhome') { if (hMsg) toast(hMsg); first ? render('n') : refresh(); } });
  return hSyncing;
}
function queueMark(id, on) {
  HO.items[id] = on ? 'khatam' : null; saveHome(); clearTimeout(queueMark.t);
  queueMark.t = setTimeout(function () { if (HH && HD && !HH.local) pushOutbox(helperClient(HH)).then(saveHome, function () { /* retried on the next sync */ }); }, 500);
}
function onItem(btn) {
  var id = btn.dataset.v, it = L.byId(HD.items, id); if (!it) return;
  if (L.onTheWay(HORD)[id] && HS.need[id]) { toast(t('say_item_way', { name: nm(it) })); return; }
  var on = L.toggleNeed(HS, id);
  btn.setAttribute('aria-pressed', on); queueMark(id, on); buzz();
  if (on) speakItemQuiet();
  var d = $('#dock'), n = pendingLines().length, had = d.querySelector('#bhejo');
  if (had && n) had.querySelector('span').textContent = t('send_n', { n: n });
  else { var nv = d.querySelector('.nav'); setDock(bhejoHtml(n) + (nv ? nv.outerHTML : ''), true); }
}
function speakItemQuiet() { /* a tap is silent: voice is only used by the Listen button */ }
function bhejo(btn) {
  var d = L.buildOrder(HD, HS, L.onTheWay(HORD)), lines = d.lines.filter(function (l) { var it = L.byId(HD.items, l.id); return it && L.roleSees(hRole(), L.sectionOf(HD, it)); });
  if (!lines.length) { toast(t('nothing_marked')); return; }
  if (HH.local) {
    var text = L.orderText(lines, I.lang(), t('order_title', { name: S.me.name }), function (u) { return t('u_' + u); }), url = L.whatsappUrl(HH.ownerPhone, text);
    KaiUI.busy(btn, Promise.resolve(), 700).then(function () {
      if (window.KaiAndroid && KaiAndroid.whatsapp) { try { KaiAndroid.whatsapp(url); } catch (e) { KaiAndroid.share(text); } }
      else if (window.__khOpen) window.__khOpen(url); else window.open(url, '_blank', 'noopener');
      HS.need = {}; saveHome(); toast(t('sent_wa')); refresh();
    });
    return;
  }
  var c = helperClient(HH), total = lines.reduce(function (a, l) { return a + l.price; }, 0);
  var p = minShow(pushOutbox(c).then(function () { return c.sendOrder(HH.homeId, { no: Math.floor(Date.now() / 1000) % 2000000000, k: today(), lines: lines, total: total, sec: L.orderSec(HD, hRole()) }); }), 900);
  KaiUI.busy(btn, p, 900).then(function () {
    speak(t('say_sent')); return syncHome();
  }, function (e) { toast(e && e.denied ? t('err_removed') : t('say_offline')); });
}

// ---------- owner ----------
var OL = { members: [], orders: [], online: null, loaded: false }, pendingSave = null, ownerTimer = null;
function oc2() { return ownerClient(); }
function linked() { var c = oc2(); return !!(c && c.signedIn() && S.owner.homeId); }
function dataOf() { var c = S.owner.config; return L.validateData({ version: 3, homeId: S.owner.homeId || 'draft', items: c.items, dishes: c.dishes, groups: c.groups, sections: c.sections, plan: c.plan, settings: c.settings || {} }); }
function setSyn(kind) {
  var el = $('#syn'); clearTimeout(setSyn.t);
  if (kind === 'saving') el.innerHTML = '<span class="kai-load sm" aria-label="' + esc(t('saving')) + '"></span>';
  else if (kind === 'saved') { el.innerHTML = '<svg class="i" viewBox="0 0 24 24" style="color:var(--accent);animation:kai-pop var(--sp-fast) both" aria-label="' + esc(t('saved')) + '">' + ICONS.check + '</svg>'; setSyn.t = setTimeout(function () { el.innerHTML = ''; }, 1600); }
  else el.innerHTML = '';
}
function changed() {
  save(); if (!linked()) return;
  clearTimeout(pendingSave); setSyn('saving');
  pendingSave = setTimeout(function () {
    oc2().saveHome(S.owner.homeId, { config: S.owner.config, ownerName: S.me.name, houseNo: S.me.house, ownerPhone: S.me.phone.slice(0, 20), ownerPhoto: S.me.photo })
      .then(function () { pendingSave = null; setSyn('saved'); }, function (e) { pendingSave = null; setSyn(''); toast(e.message); });
  }, 700);
}
function who(uid) {
  var m = OL.members.filter(function (x) { return x._id === uid; })[0], c = oc2();
  if (!m) return uid === (c && c.uid()) ? t('you') : t('helper_gone'); if (m.role === 'owner') return t('you');
  var lab = S.owner.helpers[m.code]; return m.name || (lab && lab.name) || t('role_' + m.role);
}
function secOf(id) { var d = dataOf(), it = L.byId(d.items, id); return it ? L.sectionOf(d, it) : 'kitchen'; }
function pull() {
  var c = oc2(); if (!linked()) return Promise.resolve();
  KaiUI.strip($('#prog'), true);
  return Promise.all([c.listOrders(S.owner.homeId), c.listMembers(S.owner.homeId)]).then(function (r) { OL.orders = r[0]; OL.members = r[1]; OL.online = true; OL.loaded = true; })
    .catch(function () { OL.online = false; OL.loaded = true; })
    .then(function () { KaiUI.strip($('#prog'), false); if (R.name === 'owner') refresh(); });
}
function startOwnerSync() { clearInterval(ownerTimer); if (!linked()) { OL.loaded = true; return; } minShow(pull(), 700).then(function () { if (R.name === 'owner') render('n'); }); ownerTimer = setInterval(function () { if (document.visibilityState === 'visible' && R.name === 'owner') pull(); }, 30000); }
var OTABS = ['orders', 'helpers', 'dishes', 'items'], OTAB_ICON = { orders: 'inbox', helpers: 'users', dishes: 'dish', items: 'basket' }, OTAB_KEY = { orders: 'tab_orders', helpers: 'tab_helpers', dishes: 'tab_dishes', items: 'tab_items' };
function ownerNav(cur) {
  var open = L.mergeOrders(OL.orders, who), b = open.hasSent ? open.count : 0;
  return '<nav class="nav">' + OTABS.map(function (x) { return '<button data-a="otab" data-v="' + x + '" class="' + (x === cur ? 'on' : '') + '">' + ic(OTAB_ICON[x]) + esc(t(OTAB_KEY[x])) + (x === 'orders' && b ? '<span class="badge">' + b + '</span>' : '') + '</button>'; }).join('') + '</nav>';
}
var mealTab = 'breakfast';
var CATALOG = L.defaultData().dishes;
V.owner = function (p) {
  var cur = OTABS.indexOf(p.tab) >= 0 ? p.tab : 'orders', h = '', dock = '', d = dataOf();
  if (cur === 'orders') {
    if (!linked()) h = '<div class="empty" data-s><span class="shape">' + ic('inbox') + '</span><b>' + esc(t('inbox_empty')) + '</b></div>';
    else if (!OL.loaded) h = skelHtml('r', 4);
    else {
      var mg = L.mergeOrders(OL.orders, who);
      if (!mg.count) h = '<div class="empty" data-s><span class="shape">' + ic('inbox') + '</span><b>' + esc(t('inbox_empty')) + '</b></div>';
      else {
        h = '<div class="lbl" data-s>' + esc(t('n_items', { n: mg.count })) + '</div><div class="card" data-s>' + mg.lines.map(function (l) {
          return '<div class="row">' + plate(l) + '<span class="t">' + esc(nm(l)) + '<small>' + esc(fmtQty(l.qty, l.unit)) + ' · ' + esc(t('asked_by', { who: l.by.join(', ') })) + '</small></span>' + (l.status === 'ordered' ? '<span class="chip hi">' + esc(t('ordered')) + '</span>' : '') + '</div>';
        }).join('') + '</div>';
        dock = '<div class="act"><button class="btn primary" data-a="' + (mg.hasSent ? 'mark-ordered' : 'mark-delivered') + '" id="markbtn">' + ic('check') + esc(t(mg.hasSent ? 'mark_ordered' : 'mark_delivered')) + '</button></div>';
      }
    }
  } else if (cur === 'helpers') {
    if (!cfg()) { h = connectCard(); dock = '<div class="act"><button class="btn primary" data-a="helper-new">' + ic('plus') + esc(t('add_helper')) + '</button></div>'; }
    else if (!linked()) h = '<div class="card pad cap" data-s>' + esc(t('google_need')) + '</div>';
    else {
      var hs = OL.members.filter(function (m) { return m.role !== 'owner'; }), joined = {};
      hs.forEach(function (m) { joined[m.code] = 1; });
      var rows = hs.map(function (m) {
        var lab = S.owner.helpers[m.code] || {}, hn = m.name || lab.name || t('role_' + m.role);
        return '<div class="row" data-member="' + esc(m._id) + '">' + avatar('', hn) + '<span class="t">' + esc(hn) + '<small>' + esc(t('role_' + m.role)) + '</small></span><button class="btn text sm" data-a="rm-helper" data-v="' + esc(m._id) + '">' + esc(t('remove')) + '</button></div>';
      });
      Object.keys(S.owner.helpers).filter(function (cd) { return !joined[cd]; }).forEach(function (cd) {
        var lab = S.owner.helpers[cd];
        rows.push('<div class="row">' + avatar('', lab.name || t('role_' + lab.role)) + '<span class="t">' + esc(lab.name || t('role_' + lab.role)) + '<small>' + esc(t('role_' + lab.role)) + ' · ' + esc(t('invited')) + '</small></span><button class="ib" data-a="rm-invite" data-v="' + esc(cd) + '" aria-label="' + esc(t('remove')) + '">' + ic('trash') + '</button></div>');
      });
      if (!rows.length) h = '<div class="empty" data-s><span class="shape">' + ic('users') + '</span><b>' + esc(t('helpers_empty')) + '</b></div>';
      else h = '<div class="card" data-s>' + rows.join('') + '</div>';
      dock = '<div class="act"><button class="btn primary" data-a="helper-new">' + ic('plus') + esc(t('add_helper')) + '</button></div>';
    }
  } else if (cur === 'dishes') {
    h = '<div class="seg" data-s>' + L.MEALS.map(function (m) { return '<button data-a="meal" data-v="' + m + '" class="' + (m === mealTab ? 'on' : '') + '">' + esc(t(m)) + '</button>'; }).join('') + '</div><div class="card" data-s>';
    var list = CATALOG.filter(function (c) { return c.meals.indexOf(mealTab) >= 0; });
    d.dishes.filter(function (x) { return x.custom; }).forEach(function (x) { list.push(x); });
    list.forEach(function (c) {
      var mine = L.byId(d.dishes, c.id), on = !!(mine && mine.meals.indexOf(mealTab) >= 0), src = mine || c;
      h += '<div class="row" data-dish="' + esc(c.id) + '"><button class="t" data-a="dish-edit" data-v="' + esc(c.id) + '" style="display:flex;align-items:center;gap:14px;flex:1;text-align:left;min-height:48px">' + plate(src) + '<span class="t">' + esc(nm(src)) + (src.recipe ? '<small>' + esc(t('recipe')) + '</small>' : '') + '</span></button>' +
        '<button role="switch" aria-checked="' + on + '" aria-label="' + esc(nm(src)) + '" data-a="dish-toggle" data-v="' + esc(c.id) + '" style="padding:10px 0 10px 8px"><span class="sw"></span></button></div>';
    });
    h += '</div>';
    dock = '<div class="act"><button class="btn primary" data-a="dish-new">' + ic('plus') + esc(t('add_dish')) + '</button></div>';
  } else {
    h = '<p class="lead" data-s style="margin-bottom:6px">' + esc(t('items_note')) + '</p>';
    d.groups.forEach(function (g) {
      var its = d.items.filter(function (it) { return it.group === g.id; }); if (!its.length) return;
      h += '<div class="grp" data-s>' + esc(nm(g)) + '</div><div class="card" data-s>' + its.map(function (it) {
        var on = L.orderOK(it.order);
        return '<div class="row" data-item="' + esc(it.id) + '"><button class="t" data-a="item-toggle" data-v="' + esc(it.id) + '" style="display:flex;align-items:center;gap:12px;flex:1;min-width:0;text-align:left;min-height:48px">' + plate(it) + '<span class="t">' + esc(nm(it)) + '</span></button>' +
          '<label class="qty"><input type="number" inputmode="decimal" min="0.1" step="any" data-qty="' + esc(it.id) + '" aria-label="' + esc(t('qty')) + '" value="' + L.fmtNum(it.order.qty) + '"><span>' + esc(t('u_' + it.order.unit)) + '</span></label>' +
          '<button role="switch" aria-checked="' + on + '" aria-label="' + esc(nm(it)) + '" data-a="item-toggle" data-v="' + esc(it.id) + '" style="padding:10px 0 10px 4px"><span class="sw"></span></button></div>';
      }).join('') + '</div>';
    });
  }
  return { title: S.me.house || S.me.name || '', back: false, me: true, html: h, dock: dock + ownerNav(cur) };
};
function connectCard() {
  return '<div class="card pad" data-s><b style="font:700 18px/1.4 var(--kai-font)">' + esc(t('connect_title')) + '</b><p class="cap" style="margin:6px 0 12px">' + esc(t('connect_note')) + '</p><label class="field"><textarea id="cfgtext" spellcheck="false" placeholder="{ apiKey: &quot;AIza...&quot;, projectId: &quot;kai-home&quot; }"></textarea></label><div id="cfgerr" class="err"></div><button class="btn tonal" data-a="connect">' + esc(t('connect_btn')) + '</button></div>';
}
function dishNames(x) { return { hi: x.hi || '', en: x.en || '', ne: x.ne || '' }; }
V.dishedit = function (p) {
  var d = dataOf(), x = p.id ? (L.byId(d.dishes, p.id) || L.byId(CATALOG, p.id)) : null, dr = p.draft || (x ? { names: dishNames(x), recipe: x.recipe || '', meals: (L.byId(d.dishes, p.id) || { meals: [] }).meals.slice(), emoji: x.emoji || '🍽️' } : { names: { hi: '', en: '', ne: '' }, recipe: '', meals: [mealTab], emoji: '🍽️' });
  p.draft = dr;
  var order = [I.lang()].concat(L.LANGS.filter(function (l) { return l !== I.lang(); })), h = '<h2 class="big" data-s>' + esc(x ? nm(x) : t('add_dish')) + '</h2>';
  order.forEach(function (l, i) { h += '<label class="field" data-s><span>' + esc(t('name_in', { lang: t('lang_' + l) })) + (i ? ' (' + esc(t('optional')) + ')' : '') + '</span><input data-n="' + l + '" type="text" maxlength="60" value="' + esc(dr.names[l]) + '"></label>'; });
  h += '<label class="field" data-s><span>' + esc(t('recipe_link')) + ' (' + esc(t('optional')) + ')</span><input id="d-link" type="url" maxlength="300" inputmode="url" placeholder="https://youtu.be/..." value="' + esc(dr.recipe) + '"></label><div id="derr" class="err" role="alert"></div>';
  h += '<div class="lbl" data-s>' + esc(t('pick_meals')) + '</div><div class="seg" data-s>' + L.MEALS.map(function (m) { return '<button data-a="dd-meal" data-v="' + m + '" class="' + (dr.meals.indexOf(m) >= 0 ? 'on' : '') + '">' + esc(t(m)) + '</button>'; }).join('') + '</div>';
  if (x && x.custom) h += '<button class="btn danger" data-s data-a="dish-del" style="margin-top:14px">' + ic('trash') + esc(t('delete')) + '</button>';
  return { title: '', back: true, html: h, dock: '<div class="act"><button class="btn primary" data-a="dish-save" id="dsave">' + esc(t('save')) + '</button></div>' };
};
function saveDish() {
  var p = R.p, dr = p.draft, err = $('#derr'); if (!dr) return;
  $('#stage .scr.cur').querySelectorAll('[data-n]').forEach(function (i) { dr.names[i.dataset.n] = i.value.trim(); });
  var raw = ($('#d-link').value || '').trim(), link = L.cleanRecipeLink(raw);
  if (raw && !link) { err.textContent = t('bad_link'); return; }
  if (!dr.names.hi && !dr.names.en && !dr.names.ne) { err.textContent = t('dish_need_name'); return; }
  var c = S.owner.config, ex = p.id ? L.byId(c.dishes, p.id) : null, cat = p.id ? L.byId(CATALOG, p.id) : null;
  if (!ex) { ex = Object.assign({}, cat || { id: 'c_' + KC.makeId(8), emoji: dr.emoji, needs: [], custom: true }); ex.meals = []; c.dishes.push(ex); }
  ex.hi = dr.names.hi; ex.en = dr.names.en; ex.ne = dr.names.ne; ex.recipe = link; ex.meals = dr.meals.slice();
  if (!ex.custom && !ex.meals.length) c.dishes = c.dishes.filter(function (d) { return d !== ex; });
  changed(); back();
}
V.helpernew = function (p) {
  var dr = p.draft || (p.draft = { name: '', role: 'cook' }), h = '<h2 class="big" data-s>' + esc(t('add_helper')) + '</h2>' + field('h-name', t('helper_name') + ' (' + t('optional') + ')', dr.name, '', 'text');
  h += '<div class="lbl" data-s>' + esc(t('helper_role')) + '</div><div class="seg" data-s>' + L.ROLES.map(function (r) { return '<button data-a="hr-role" data-v="' + r + '" class="' + (dr.role === r ? 'on' : '') + '">' + esc(t('role_' + r)) + '</button>'; }).join('') + '</div><div id="herr" class="err" role="alert"></div>';
  return { title: '', back: true, html: h, dock: '<div class="act"><button class="btn primary" data-a="make-code" id="mkcode">' + esc(t('make_code')) + '</button></div>' };
};
function joinBase() { return (location.protocol === 'file:' ? SITE : new URL('./', location.href).href) + 'join/'; }
function qrSvg(text) {
  var q = qrcode(0, 'M'); q.addData(text); q.make(); var n = q.getModuleCount(), d = '';
  for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (q.isDark(r, c)) d += 'M' + c + ' ' + r + 'h1v1h-1z';
  return '<svg viewBox="-2 -2 ' + (n + 4) + ' ' + (n + 4) + '" role="img" aria-label="QR"><path d="' + d + '" fill="#000"/></svg>';
}
V.helpercode = function (p) {
  var c = p.code;
  if (c.local) return { title: '', back: false, html: '<h2 class="big" data-s>' + esc(c.name || t('role_' + c.role)) + '</h2><p class="lead" data-s>' + esc(t('role_' + c.role)) + '</p><div class="card pad cap" data-s>' + esc(t('link_note')) + '</div>',
    dock: '<div class="act"><button class="btn primary" data-a="share-code">' + esc(t('send_whatsapp')) + '</button><button class="btn" data-a="code-done">' + esc(t('done')) + '</button></div>' };
  var link = KC.joinLink(joinBase(), c.code, cfg()), lab = S.owner.helpers[c.code] || {};
  var h = '<h2 class="big" data-s>' + esc(lab.name || t('role_' + c.role)) + '</h2><p class="lead" data-s>' + esc(t('role_' + c.role)) + '</p><div class="code" data-s id="thecode">' + esc(c.code) + '</div><div class="qr" data-s>' + qrSvg(link) + '</div><p class="cap" data-s style="text-align:center">' + esc(t('code_note', { t: c.expiresAt.toLocaleString(I.lang() === 'en' ? 'en-IN' : I.lang() + '-IN', { weekday: 'short', hour: 'numeric', minute: '2-digit' }) })) + '</p>';
  return { title: '', back: false, html: h, dock: '<div class="act"><button class="btn tonal" data-a="share-code">' + esc(t('send_whatsapp')) + '</button><button class="btn primary" data-a="code-done">' + esc(t('done')) + '</button></div>' };
};

// ---------- owner actions ----------
function ownerAction(a, v, btn) {
  var c = S.owner.config;
  if (a === 'otab') { R.p = { tab: v }; render('n'); if (v === 'orders' || v === 'helpers') pull(); return true; }
  if (a === 'meal') { mealTab = v; refresh(); return true; }
  if (a === 'dish-toggle') {
    var d = L.byId(c.dishes, v), cat = L.byId(CATALOG, v), on = d && d.meals.indexOf(mealTab) >= 0;
    if (!d) { d = Object.assign({}, cat); d.meals = []; c.dishes.push(d); }
    if (on) d.meals = d.meals.filter(function (m) { return m !== mealTab; }); else d.meals.push(mealTab);
    if (!d.meals.length && !d.custom) c.dishes = c.dishes.filter(function (x) { return x !== d; });
    btn.setAttribute('aria-checked', !on); changed(); return true;
  }
  if (a === 'item-toggle') { var it = L.byId(c.items, v), on2 = L.orderOK(it.order); L.setAllowed(it, !on2); var sw = btn.parentNode.querySelector('[role=switch]'); if (sw) sw.setAttribute('aria-checked', !on2); changed(); return true; }
  if (a === 'dish-edit') { nav('dishedit', { id: v }, 'f'); return true; }
  if (a === 'dish-new') { nav('dishedit', {}, 'f'); return true; }
  if (a === 'dd-meal') { var dr = R.p.draft, i = dr.meals.indexOf(v); if (i >= 0) dr.meals.splice(i, 1); else dr.meals.push(v); btn.classList.toggle('on'); return true; }
  if (a === 'dish-save') { saveDish(); return true; }
  if (a === 'dish-del') { S.owner.config.dishes = c.dishes.filter(function (x) { return x.id !== R.p.id; }); changed(); back(); return true; }
  if (a === 'helper-new') { nav('helpernew', {}, 'f'); return true; }
  if (a === 'hr-role') { R.p.draft.role = v; btn.parentNode.querySelectorAll('button').forEach(function (b) { b.classList.toggle('on', b === btn); }); return true; }
  if (a === 'make-code') {
    var dr2 = R.p.draft; dr2.name = ($('#h-name').value || '').trim();
    if (!cfg()) {
      var link = joinBase() + '#l=' + L.packHome({ name: S.me.name, house: S.me.house, phone: S.me.phone }, S.owner.config, dr2.role);
      R = { name: 'helpercode', p: { code: { local: true, link: link, role: dr2.role, name: dr2.name } } }; render('f'); return true;
    }
    var pr = minShow(oc2().makeJoinCode(S.owner.homeId, { ownerName: S.me.name, houseNo: S.me.house, role: dr2.role }), 700).then(function (r) { S.owner.helpers[r.code] = { name: dr2.name, role: r.role }; save(); return r; });
    KaiUI.busy(btn, pr, 700).then(function (r) { R = { name: 'helpercode', p: { code: r } }; render('f'); pull(); }, function (e) { $('#herr').textContent = e.message; });
    return true;
  }
  if (a === 'share-code') {
    var cd = R.p.code, msg = cd.local ? t('share_link', { house: S.me.house, link: cd.link }) : t('share_msg', { house: S.me.house, link: KC.joinLink(joinBase(), cd.code, cfg()), code: cd.code });
    if (navigator.share) navigator.share({ text: msg }).catch(function () { /* cancelled */ });
    else if (window.KaiAndroid && KaiAndroid.share) KaiAndroid.share(msg); else if (window.__khOpen) window.__khOpen(L.whatsappUrl('', msg)); else location.href = L.whatsappUrl('', msg);
    return true;
  }
  if (a === 'code-done') { stack = []; R = { name: 'owner', p: { tab: 'helpers' } }; render('b'); return true; }
  if (a === 'rm-invite') { delete S.owner.helpers[v]; save(); refresh(); return true; }
  if (a === 'rm-helper') {
    var mm = OL.members.filter(function (x) { return x._id === v; })[0] || {}, lb = S.owner.helpers[mm.code] || {}, hn = mm.name || lb.name || t('role_' + (mm.role || 'both'));
    ask(t('remove_helper_t', { name: hn }), t('remove_helper_q'), t('remove'), true).then(function (y) {
      if (!y) return;
      var row = document.querySelector('[data-member="' + v + '"]'); if (row) row.classList.add('going');
      minShow(oc2().removeMember(S.owner.homeId, v), 450).then(function () { if (mm.code) delete S.owner.helpers[mm.code]; save(); OL.members = OL.members.filter(function (x) { return x._id !== v; }); toast(t('removed')); refresh(); pull(); }, function (e) { if (row) row.classList.remove('going'); toast(e.message); });
    });
    return true;
  }
  if (a === 'mark-ordered' || a === 'mark-delivered') {
    var st = a === 'mark-ordered' ? 'ordered' : 'delivered', mg = L.mergeOrders(OL.orders, who);
    if (st === 'delivered' && !confirm(t('confirm_delivered'))) return true;
    var pr2 = minShow(oc2().setOrderStatus(S.owner.homeId, mg.orderIds, st, mg.lines, secOf), 700);
    KaiUI.busy(btn, pr2, 500).then(function () { return pull(); }, function (e) { toast(e.message); });
    return true;
  }
  if (a === 'test-signin') { ownerSignedIn(oc2().signInWithGoogle(JSON.stringify({ sub: QS('sub', 'test-owner'), email: QS('sub', 'test-owner') + '@example.com', email_verified: true }))); return true; }
  if (a === 'connect') {
    try { S.cfg = KC.parseConfig($('#cfgtext').value); oc = null; save(); render('n'); } catch (e) { $('#cfgerr').textContent = t('connect_bad'); }
    return true;
  }
  return false;
}

// ---------- profile, log out, account delete, leave a home ----------
// Log out rule: Kai forgets everything it saved on THIS phone (language, role, name, homes, tokens), because a shared
// or handed-on phone must not show the last person's homes. What is in the cloud stays: an owner gets it back by signing
// in with Google again. A helper's account is tied to this phone (no Google, no SMS), so after a log out she joins again
// with a new code. Lists that were only on this phone (no cloud yet) are erased, and the question says so first.
function cloudHomes() { return S.homes.filter(function (x) { return !x.local; }); }
V.profile = function () {
  var owner = S.role === 'owner', c = cfg(), cl = owner && c ? ownerClient() : null, h;
  var acct = owner ? (cl && cl.signedIn() ? t('acct_google', { email: cl.email() || 'Google' }) : t('acct_local')) : (cloudHomes().length ? t('acct_phone') : t('acct_local'));
  h = '<label class="photo" data-s><span id="phav">' + avatar(S.me.photo, S.me.name, 'xl') + '</span><span><b style="font:600 17px/1.4 var(--kai-font);display:block">' + esc(S.me.photo ? t('change_photo') : t('add_photo')) + '</b><span class="cap">' + esc(t('role_' + S.role)) + '</span></span><input type="file" accept="image/*" id="photo"></label>';
  h += '<label class="field" data-s><span>' + esc(t('f_name')) + '</span><input id="p-name" type="text" maxlength="60" autocomplete="off" value="' + esc(S.me.name) + '">' + (owner ? '' : '<small>' + esc(t('shown_name')) + '</small>') + '</label>';
  if (owner) h += '<label class="field" data-s><span>' + esc(t('f_house')) + '</span><input id="p-house" type="text" maxlength="30" autocomplete="off" value="' + esc(S.me.house) + '"></label>';
  h += '<div id="perr" class="err" role="alert"></div><div class="card pad cap" data-s id="acct">' + esc(acct) + '</div>';
  if (!owner && S.homes.length) {
    h += '<div class="lbl" data-s>' + esc(t('homes')) + '</div><div class="card" data-s>' + S.homes.map(function (x) {
      return '<div class="row" data-home="' + esc(x.homeId) + '">' + avatar(safePhoto(x.ownerPhoto), x.ownerName) + '<span class="t">' + esc(x.ownerName || '') + '<small>' + esc(x.houseNo || '') + ' · ' + esc(t('role_' + (x.role || 'both'))) + '</small></span><button class="btn text sm" data-a="leave-home" data-v="' + esc(x.homeId) + '">' + esc(t('leave_home')) + '</button></div>';
    }).join('') + '</div>';
  }
  h += '<div class="stack" data-s><button class="btn tonal" data-a="log-out" id="logout">' + esc(t('log_out')) + '</button><button class="btn danger" data-a="del-acct" id="delacct">' + esc(t('delete_account')) + '</button><button class="btn text" data-a="privacy">' + esc(t('privacy')) + '</button></div>';
  return { title: t('profile'), back: true, html: h, dock: '<div class="act"><button class="btn primary" data-a="prof-save" id="psave">' + esc(t('save')) + '</button></div>' };
};
function saveProfile(btn) {
  var n = ($('#p-name').value || '').trim(), err = $('#perr'), owner = S.role === 'owner';
  if (!n) { err.textContent = t('name_needed'); return; }
  var house = owner ? ($('#p-house').value || '').trim() : '';
  if (owner && !house) { err.textContent = t('house_needed'); return; }
  err.textContent = ''; S.me.name = n; if (owner) S.me.house = house; save();
  var work;
  if (owner) { changed(); work = linked() ? oc2().saveProfile({ name: n, lang: I.lang(), kind: 'owner' }).catch(function () { /* optional */ }) : Promise.resolve(); }
  else work = Promise.all(cloudHomes().map(function (x) { var hc = helperClient(x); return Promise.all([hc.setMyName(x.homeId, n), hc.saveProfile({ name: n, lang: I.lang(), kind: 'helper' })]).catch(function () { /* offline: next time */ }); }));
  KaiUI.busy(btn, minShow(work, 500), 600).then(function () { toast(t('saved')); back(); });
}
function flushOwner() {
  if (!pendingSave || !linked()) return Promise.resolve();
  clearTimeout(pendingSave); pendingSave = null;
  return oc2().saveHome(S.owner.homeId, { config: S.owner.config, ownerName: S.me.name, houseNo: S.me.house, ownerPhone: S.me.phone.slice(0, 20), ownerPhoto: S.me.photo }).catch(function () { /* kept in the question text */ });
}
function signOutAll() {
  if (oc) oc.signOut(); Object.keys(hcs).forEach(function (k) { hcs[k].signOut(); });
  try { if (window.google && google.accounts && google.accounts.id) google.accounts.id.disableAutoSelect(); } catch (e) { /* not loaded */ }
}
function logOut() {
  var owner = S.role === 'owner', q = owner ? (linked() ? 'log_out_q_owner' : 'log_out_q_local') : (S.homes.length && !cloudHomes().length ? 'log_out_q_local' : 'log_out_q_helper');
  ask(t('log_out'), t(q), t('log_out'), true).then(function (y) {
    if (!y) return;
    flushOwner().then(function () { signOutAll(); resetAll(); toast(t('signed_out')); });
  });
}
function deleteAccount(btn) {
  var owner = S.role === 'owner';
  ask(t('delete_account'), t(owner ? 'delete_q_owner' : 'delete_q_helper'), t('delete_yes'), true).then(function (y) {
    if (!y) return;
    var work;
    if (owner) work = linked() ? oc2().deleteAccount() : Promise.resolve();
    else {
      var seen = {};
      work = Promise.all(cloudHomes().filter(function (x) { var k = x.projectId + (x.emulator ? 'e' : ''); if (seen[k]) return false; return (seen[k] = true); }).map(function (x) {
        // A helper's sign-in cannot be renewed (it lives on this phone), so when Firebase asks for a fresh sign-in
        // at the very last step, her data is already gone and only an empty sign-in record stays.
        return helperClient(x).deleteAccount().catch(function (e) { if (!/CREDENTIAL_TOO_OLD|TOKEN_EXPIRED/.test(String(e && e.message))) throw e; });
      }));
    }
    KaiUI.busy(btn, minShow(work, 700), 500).then(function () { signOutAll(); resetAll(); toast(t('deleted')); }, function (e) {
      if (owner && /CREDENTIAL_TOO_OLD|TOKEN_EXPIRED/.test(String(e && e.message))) { localStorage.setItem('kaiDeletePending', '1'); signOutAll(); resetAll(); toast(t('relogin')); return; }
      toast(/fetch|network|Failed/i.test(String(e && e.message)) ? t('err_net') : t('err_generic'));
    });
  });
}
function forgetHome(id) {
  S.homes = S.homes.filter(function (x) { return x.homeId !== id; }); try { localStorage.removeItem(hkey(id)); } catch (e) { /* gone */ }
  if (HH && HH.homeId === id) { HH = null; HD = null; } save();
}
function leaveHome(id) {
  var x = S.homes.filter(function (h) { return h.homeId === id; })[0]; if (!x) return;
  ask(t('leave_home'), t('leave_home_q', { name: x.ownerName || x.houseNo || '' }), t('leave_home'), true).then(function (y) {
    if (!y) return;
    var row = document.querySelector('[data-home="' + id + '"]'); if (row) row.classList.add('going');
    var p = x.local ? Promise.resolve() : helperClient(x).leaveHome(id).catch(function (e) { if (!e.denied) throw e; /* already removed by the owner */ });
    minShow(p, 450).then(function () { forgetHome(id); toast(t('left_home')); stack = stack.filter(function (s) { return s.name !== 'hhome'; }); refresh(); }, function (e) { if (row) row.classList.remove('going'); toast(t('err_net')); });
  });
}

// ---------- events ----------
function onClick(e) {
  var btn = e.target.closest('[data-a]'); if (!btn || btn.disabled) return;
  var a = btn.dataset.a, v = btn.dataset.v;
  if (a !== 'item') buzz();
  if (a === 'back') { back(); return; }
  if (a === 'lang-sheet') { langSheet(); return; }
  if (a === 'ask-ok' || a === 'ask-no') { askAnswer(a === 'ask-ok'); return; }
  if (a === 'profile') { if (R.name !== 'profile') nav('profile', { from: R.name }, 'f'); return; }
  if (a === 'prof-save') { saveProfile(btn); return; }
  if (a === 'log-out') { logOut(); return; }
  if (a === 'del-acct') { deleteAccount(btn); return; }
  if (a === 'leave-home') { leaveHome(v); return; }
  if (a === 'privacy') { var pu = SITE + 'privacy/'; if (window.KaiAndroid && KaiAndroid.open) { try { KaiAndroid.open(pu); return; } catch (x) { /* fall through */ } } if (window.__khOpen) return window.__khOpen(pu); window.open(pu, '_blank', 'noopener'); return; }
  if (a === 'set-lang') { setLang(v); closeSheet(); setTimeout(function () { render('n'); }, 120); return; }
  if (a === 'start-over') { ask(t('start_over'), t('start_over_q'), t('yes_erase'), true).then(function (y) { if (y) resetAll(); }); return; }
  if (a === 'pick-lang') { setLang(v); document.querySelectorAll('#stage .choice').forEach(function (b) { b.classList.toggle('on', b === btn); }); setTimeout(function () { nav('role', {}, 'f'); }, 420); return; }
  if (a === 'pick-role') { S.role = v; save(); document.querySelectorAll('#stage .choice').forEach(function (b) { b.classList.toggle('on', b === btn); }); setTimeout(function () { nav('reg', {}, 'f'); }, 420); return; }
  if (a === 'reg-go') { regGo(btn); return; }
  if (a === 'join-open') { pj = null; nav('join', {}, 'f'); return; }
  if (a === 'join-go') { startJoin($('#jcode').value); return; }
  if (a === 'join-yes') { confirmJoin(btn); return; }
  if (a === 'join-no') { pj = null; refresh(); return; }
  if (a === 'open-home') { openHome(v); return; }
  if (a === 'tab') { tab(v); return; }
  if (a === 'item') { onItem(btn); return; }
  if (a === 'bhejo') { bhejo(btn); return; }
  if (a === 'say') { var dd = L.dishFor(HD, HS, today(), v); speak(t(v) + '. ' + (dd ? nm(dd) : t('no_dish'))); return; }
  if (a === 'recipe') { var dh = L.byId(HD.dishes, v), u = dh ? L.cleanRecipeLink(dh.recipe) : ''; if (!u) return; if (window.KaiAndroid && KaiAndroid.open) { try { KaiAndroid.open(u); return; } catch (x) { /* fall through */ } } if (window.__khOpen) return window.__khOpen(u); window.open(u, '_blank', 'noopener'); return; }
  ownerAction(a, v, btn);
}
document.addEventListener('click', onClick);
$('#sheet').addEventListener('click', function (e) { if (e.target.id === 'sheet') { if (askDone) askAnswer(false); else closeSheet(); } });
document.addEventListener('change', function (e) {
  if (e.target.id !== 'photo' || !e.target.files[0]) return;
  readPhoto(e.target.files[0]).then(function (p) { S.me.photo = p; save(); var n = $('#phav'); if (n) n.innerHTML = avatar(p, S.me.name, 'xl'); if (S.role === 'owner' && R.name === 'profile') changed(); }, function () { toast(t('photo_big')); });
});
document.addEventListener('change', function (e) {
  var id = e.target.dataset && e.target.dataset.qty; if (!id) return;
  var it = L.byId(S.owner.config.items, id), q = parseFloat(String(e.target.value).replace(',', '.'));
  if (!it) return;
  if (!(q > 0 && q <= 1000)) { e.target.value = L.fmtNum(it.order.qty); return; }
  it.order.qty = Math.round(q * 100) / 100; if (it.order.maxWeek !== null && it.order.maxWeek < it.order.qty) it.order.maxWeek = null;
  e.target.value = L.fmtNum(it.order.qty); changed();
});
document.addEventListener('input', function (e) { if (e.target.id === 'f-name') { S.me.name = e.target.value; var n = $('#phav .av'); if (n && !S.me.photo) n.textContent = Array.from(S.me.name.trim() || '?')[0].toUpperCase(); } });
function resetAll() {
  clearInterval(ownerTimer);
  Object.keys(localStorage).filter(function (k) { return /^kai[.]/.test(k); }).forEach(function (k) { localStorage.removeItem(k); });
  if (askDone) askAnswer(false); closeSheet();
  S = readS(); I.setLang('en'); oc = null; hcs = {}; HH = null; HD = null; pj = null; OL = { members: [], orders: [], online: null, loaded: false };
  root('lang', {}, 'b');
}

// ---------- start ----------
function start() {
  if (!S.lang) return root('lang');
  stack = [{ name: 'lang', p: {} }];
  if (!S.role) { R = { name: 'role', p: {} }; render('n'); return; }
  if (!(S.me.name && (S.role !== 'owner' || S.me.house))) { stack.push({ name: 'role', p: {} }); R = { name: 'reg', p: {} }; render('n'); return; }
  if (S.role === 'owner') { root('owner', { tab: 'orders' }); startOwnerSync(); return; }
  root('homes'); refreshHomes(); consumePj();
}
function consumePj() { if (S.pj) { var x = S.pj; S.pj = null; save(); pj = null; nav('join', {}, 'f'); startJoin(x); } }
window.kaiJoinLink = function (url) {
  if (S.role !== 'owner' && S.role && S.me.name) { pj = null; if (R.name !== 'join') nav('join', {}, 'f'); startJoin(url); } else { S.pj = url; save(); }
};
setInterval(function () { if (HH && R.name === 'hhome' && document.visibilityState === 'visible') syncHome(); }, 60000);
document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') { if (R.name === 'hhome') syncHome(); if (R.name === 'owner') pull(); } });
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(function () { /* offline cache is optional */ });
if (window.speechSynthesis) speechSynthesis.getVoices();
if (/[#&][cl]=/.test(location.hash)) S.pj = location.href;
start();
// Motion diagnostics (also used by the tests): why animations might not show.
function motionInfo() { return { reduced: matchMedia('(prefers-reduced-motion: reduce)').matches, linear: !!(window.CSS && CSS.supports && CSS.supports('animation-timing-function', 'linear(0, 1)')), clip: !!(window.CSS && CSS.supports && CSS.supports('clip-path', 'polygon(0 0, 1px 0, 1px 1px)')) }; }
window.KAI = { ask: ask, save: save, S: function () { return S; }, I: I, L: L, R: function () { return R; }, nav: nav, root: root, back: back, tab: tab, render: render, refresh: refresh, motion: motionInfo,
  home: function () { return { HH: HH, HD: HD, HS: HS, HORD: HORD }; }, owner: function () { return { O: S.owner, OL: OL, data: dataOf }; }, syncHome: syncHome, pull: pull, openHome: openHome, mealTab: function (m) { mealTab = m; } };
})();
