// Kai cloud link (v4, v6: owner photo, Nepali names). Shared by the Owner app and the Didi app. No SDK, no dependencies:
// Firebase Auth (anonymous) and Cloud Firestore over their REST APIs with fetch().
// Works against the real project (Spark plan) or the Firebase Local Emulator Suite.
// Security lives in firestore.rules, not here: this file is only a client.
var KaiCloud = (function () {
  var CODE_ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32 letters, no I O 0 1
  var CODE_RE = /^[A-HJ-NP-Z2-9]{6}$/;
  var JOIN_HOURS = 24;
  var STATUSES = { khatam: 1, kam: 1 }; // "hai" = no entry
  var ROLES = { cook: 1, maid: 1, both: 1 };
  var PRUNE_DAYS = 30;

  // ---------- small helpers (pure) ----------

  function randInt(n) {
    var c = (typeof crypto !== 'undefined' && crypto.getRandomValues) ? crypto : null;
    if (!c) throw new Error('No secure random');
    var b = new Uint32Array(1), lim = Math.floor(4294967296 / n) * n;
    do { c.getRandomValues(b); } while (b[0] >= lim);
    return b[0] % n;
  }
  function makeCode() { var s = ''; for (var i = 0; i < 6; i++) s += CODE_ALPHA[randInt(CODE_ALPHA.length)]; return s; }
  function makeId(n) { var a = 'abcdefghijklmnopqrstuvwxyz0123456789', s = ''; for (var i = 0; i < (n || 20); i++) s += a[randInt(a.length)]; return s; }
  function normCode(c) { return String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6); }

  // Accepts the snippet the Firebase console shows ("const firebaseConfig = {...}") or plain JSON.
  // Only apiKey and projectId are needed. Both are public by design (security is in the rules).
  function parseConfig(text) {
    var t = String(text || '');
    var key = (t.match(/["']?apiKey["']?\s*:\s*["']([A-Za-z0-9_\-]{20,60})["']/) || [])[1];
    var pid = (t.match(/["']?projectId["']?\s*:\s*["']([a-z0-9\-]{4,40})["']/) || [])[1];
    if (!key || !pid) throw new Error('Could not find apiKey and projectId');
    var gid = (t.match(/([0-9]{6,20}-[a-z0-9]{10,40}\.apps\.googleusercontent\.com)/) || [])[1];
    var out = { apiKey: key, projectId: pid }; if (gid) out.googleClientId = gid; return out;
  }

  // Join link for the QR. Data goes after "#", so GitHub Pages never sees the code in its logs.
  function joinLink(base, code, cfg) {
    var q = 'c=' + code + '&p=' + encodeURIComponent(cfg.projectId) + '&k=' + encodeURIComponent(cfg.apiKey) + (cfg.emulator ? '&e=1' : '');
    return base + '#' + q;
  }
  // Reads a join link (https ...#c=, kai://join?c=, or intent://) or a bare 6-letter code.
  function parseJoin(str) {
    var s = String(str || '').trim(), out = { code: null, projectId: null, apiKey: null, emulator: false };
    var m = s.match(/[#?&]c=([A-Za-z0-9]+)/);
    if (!m) { var c = normCode(s); if (CODE_RE.test(c) && s.replace(/[\s\-]/g, '').length === 6) out.code = c; return out; }
    out.code = normCode(m[1]); if (!CODE_RE.test(out.code)) out.code = null;
    var p = s.match(/[#?&]p=([a-z0-9\-]{4,40})(?=[&;#]|$)/), k = s.match(/[#?&]k=([A-Za-z0-9_\-]{20,60})(?=[&;#]|$)/);
    if (p) out.projectId = p[1]; if (k) out.apiKey = k[1];
    out.emulator = /[#?&]e=1(?=[&;#]|$)/.test(s);
    return out;
  }

  // ---------- Firestore value encoding ----------

  function enc(v) {
    if (v === null || v === undefined) return { nullValue: null };
    if (v instanceof Date) return { timestampValue: v.toISOString() };
    if (Array.isArray(v)) return { arrayValue: v.length ? { values: v.map(enc) } : {} };
    switch (typeof v) {
      case 'boolean': return { booleanValue: v };
      case 'number': return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
      case 'string': return { stringValue: v };
      case 'object': return { mapValue: { fields: encFields(v) } };
    }
    throw new Error('Cannot store ' + typeof v);
  }
  function encFields(o) { var f = {}; Object.keys(o).forEach(function (k) { if (o[k] !== undefined) f[k] = enc(o[k]); }); return f; }
  function dec(v) {
    if (!v || 'nullValue' in v) return null;
    if ('booleanValue' in v) return v.booleanValue;
    if ('integerValue' in v) return Number(v.integerValue);
    if ('doubleValue' in v) return Number(v.doubleValue);
    if ('stringValue' in v) return v.stringValue;
    if ('timestampValue' in v) return new Date(v.timestampValue);
    if ('arrayValue' in v) return (v.arrayValue.values || []).map(dec);
    if ('mapValue' in v) return decFields(v.mapValue.fields || {});
    return null;
  }
  function decFields(f) { var o = {}; Object.keys(f || {}).forEach(function (k) { o[k] = dec(f[k]); }); return o; }
  // Field path for update masks: plain names as is, anything else in backticks.
  function fp() { return Array.prototype.map.call(arguments, function (s) { return /^[A-Za-z_][A-Za-z0-9_]*$/.test(s) ? s : '`' + String(s).replace(/[`\\]/g, '\\$&') + '`'; }).join('.'); }
  function dayField(k) { return 'd' + String(k).replace(/-/g, ''); } // "2026-12-31" -> "d20261231"

  // ---------- client ----------

  // opts: {projectId, apiKey, emulator:{auth:'http://127.0.0.1:9199', firestore:'http://127.0.0.1:8189'}|null,
  //        fetch, storage:{getItem,setItem,removeItem}, storageKey}
  function Client(opts) {
    if (!opts || !opts.projectId || !opts.apiKey) throw new Error('Not connected: no Firebase config');
    var F = opts.fetch || (typeof fetch !== 'undefined' ? fetch.bind(globalThis) : null);
    var store = opts.storage || null, skey = opts.storageKey || ('kai.auth.' + opts.projectId);
    var emu = opts.emulator || null;
    var AUTH = emu ? emu.auth + '/identitytoolkit.googleapis.com' : 'https://identitytoolkit.googleapis.com';
    var TOKEN = emu ? emu.auth + '/securetoken.googleapis.com' : 'https://securetoken.googleapis.com';
    var FS = (emu ? emu.firestore : 'https://firestore.googleapis.com') + '/v1/';
    var ROOT = 'projects/' + opts.projectId + '/databases/(default)/documents';
    var sess = null; // {uid, refreshToken, idToken, exp}
    try { if (store) sess = JSON.parse(store.getItem(skey) || 'null'); } catch (e) { sess = null; }

    function keep() { if (store) store.setItem(skey, JSON.stringify({ uid: sess.uid, refreshToken: sess.refreshToken, email: sess.email || '' })); }
    function http(url, init) {
      return F(url, init).then(function (r) {
        return r.text().then(function (t) {
          var body = null; try { body = t ? JSON.parse(t) : null; } catch (e) { body = t; }
          if (!r.ok) {
            var msg = (body && body.error && (body.error.message || body.error.status)) || ('HTTP ' + r.status);
            var err = new Error(msg); err.status = r.status; err.denied = r.status === 403 || /PERMISSION_DENIED/.test(msg); throw err;
          }
          return body;
        });
      });
    }
    function signIn() {
      if (sess && sess.uid && sess.refreshToken) return Promise.resolve(sess.uid);
      if (opts.owner) return Promise.reject(Object.assign(new Error('Sign in with Google first'), { needSignIn: true }));
      return http(AUTH + '/v1/accounts:signUp?key=' + encodeURIComponent(opts.apiKey), {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ returnSecureToken: true })
      }).then(function (b) {
        sess = { uid: b.localId, refreshToken: b.refreshToken, idToken: b.idToken, exp: Date.now() + (+b.expiresIn - 60) * 1000 };
        keep(); return sess.uid;
      });
    }
    // Owner: Google ID token (from Google Identity Services) -> Firebase session. Same uid on every device.
    function signInWithGoogle(googleIdToken) {
      return http(AUTH + '/v1/accounts:signInWithIdp?key=' + encodeURIComponent(opts.apiKey), {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ postBody: 'id_token=' + encodeURIComponent(googleIdToken) + '&providerId=google.com', requestUri: opts.requestUri || 'http://localhost', returnSecureToken: true, returnIdpCredential: true })
      }).then(function (b) {
        sess = { uid: b.localId, refreshToken: b.refreshToken, idToken: b.idToken, exp: Date.now() + (+b.expiresIn - 60) * 1000, email: b.email || '' };
        keep(); return sess.uid;
      });
    }
    function signOut() { sess = null; if (store) store.removeItem(skey); }
    function token() {
      return signIn().then(function () {
        if (sess.idToken && sess.exp > Date.now()) return sess.idToken;
        return http(TOKEN + '/v1/token?key=' + encodeURIComponent(opts.apiKey), {
          method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
          body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(sess.refreshToken)
        }).then(function (b) {
          sess.idToken = b.id_token; sess.refreshToken = b.refresh_token; sess.uid = b.user_id;
          sess.exp = Date.now() + (+b.expires_in - 60) * 1000; keep(); return sess.idToken;
        });
      });
    }
    function api(method, path, body) {
      return token().then(function (t) {
        return http(FS + path, { method: method, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + t }, body: body ? JSON.stringify(body) : undefined });
      });
    }
    function name(path) { return ROOT + '/' + path; }
    function getDoc(path) {
      return api('GET', name(path)).then(function (d) { return Object.assign(decFields(d.fields), { _id: d.name.split('/').pop() }); })
        .catch(function (e) { if (e.status === 404) return null; throw e; });
    }
    function commit(writes) { return api('POST', ROOT + ':commit', { writes: writes }); }
    // set fields (merge when mask given), with optional server-time fields and preconditions
    function w(path, data, o) {
      o = o || {};
      var x = { update: { name: name(path), fields: encFields(data) } };
      if (o.mask) x.updateMask = { fieldPaths: o.mask };
      if (o.now) x.updateTransforms = o.now.map(function (f) { return { fieldPath: f, setToServerValue: 'REQUEST_TIME' }; });
      if (o.create) x.currentDocument = { exists: false };
      if (o.exists) x.currentDocument = { exists: true };
      return x;
    }
    function query(parent, sq) {
      return api('POST', (parent ? name(parent) : ROOT) + ':runQuery', { structuredQuery: sq }).then(function (rows) {
        return (rows || []).filter(function (r) { return r.document; }).map(function (r) { return Object.assign(decFields(r.document.fields), { _id: r.document.name.split('/').pop() }); });
      });
    }

    // ---------- Kai operations ----------

    // Owner: creates the home and the owner's member entry in one atomic write.
    function createHome(h) {
      return signIn().then(function (uid) {
        var id = makeId(20);
        var doc = { ownerUid: uid, ownerName: String(h.ownerName || '').slice(0, 60), houseNo: String(h.houseNo || '').slice(0, 30),
          ownerPhone: String(h.ownerPhone || '').slice(0, 20), config: h.config };
        if (h.ownerPhoto) doc.ownerPhoto = String(h.ownerPhoto).slice(0, 30000); // small JPEG data URL, shown on the helper's home card
        return commit([
          w('homes/' + id, doc, { create: true, now: ['createdAt', 'updatedAt'] }),
          w('homes/' + id + '/members/' + uid, { role: 'owner' }, { create: true, now: ['joinedAt'] }),
          w('users/' + uid + '/homes/' + id, { role: 'owner', ownerName: doc.ownerName, houseNo: doc.houseNo }, { create: true, now: ['joinedAt'] })
        ]).then(function () { return id; });
      });
    }
    function getHome(homeId) { return getDoc('homes/' + homeId); }
    // Owner: change name / house / phone / config (items, dishes, plan, caps).
    function saveHome(homeId, patch) {
      var keys = Object.keys(patch).filter(function (k) { return ['ownerName', 'houseNo', 'ownerPhone', 'config', 'ownerPhoto'].indexOf(k) >= 0; });
      var data = {}; keys.forEach(function (k) { data[k] = patch[k]; });
      return commit([w('homes/' + homeId, data, { mask: keys, now: ['updatedAt'], exists: true })]);
    }
    // Owner: a single-use code that expires (max 24 h) and carries the helper's role (cook / maid / both).
    // House number and owner name are shown to the helper before she joins. The helper's own name/phone
    // never goes to the cloud: the owner keeps those labels on his phone, keyed by the code.
    function makeJoinCode(homeId, info, hours) {
      return signIn().then(function (uid) {
        var role = ROLES[info.role] ? info.role : 'both';
        var code = makeCode(), exp = new Date(Date.now() + Math.min(hours || JOIN_HOURS, JOIN_HOURS) * 3600e3 - 60e3);
        return commit([w('joinCodes/' + code, { homeId: homeId, ownerUid: uid, ownerName: info.ownerName || '', houseNo: info.houseNo || '',
          role: role, used: false, expiresAt: exp }, { create: true })])
          .then(function () { return { code: code, expiresAt: exp, role: role }; });
      });
    }
    function peekCode(code) { return signIn().then(function () { return getDoc('joinCodes/' + normCode(code)); }); }
    // Helper: uses the code (marks it used) and becomes a member, in one atomic write. v7: the member entry may carry
    // the helper's first name (shown only to that home), and the reverse link users/{me}/homes/{home} is written too.
    function join(code, myName) {
      code = normCode(code);
      return signIn().then(function (uid) {
        return getDoc('joinCodes/' + code).then(function (c) {
          if (!c) throw new Error('Code not found');
          if (c.used) throw new Error('Code already used');
          if (c.expiresAt && c.expiresAt.getTime() < Date.now()) throw new Error('Code expired');
          return commit([
            w('joinCodes/' + code, { used: true, usedBy: uid }, { mask: ['used', 'usedBy'], exists: true }),
            w('homes/' + c.homeId + '/members/' + uid, myName ? { role: c.role, code: code, name: String(myName).slice(0, 40) } : { role: c.role, code: code }, { create: true, now: ['joinedAt'] }),
            w('users/' + uid + '/homes/' + c.homeId, { role: c.role, ownerName: String(c.ownerName || '').slice(0, 60), houseNo: String(c.houseNo || '').slice(0, 30) }, { create: true, now: ['joinedAt'] })
          ]).then(function () { return getHome(c.homeId).then(function (h) { return { homeId: c.homeId, home: h, role: c.role }; }); });
        });
      });
    }
    function listMembers(homeId) { return query('homes/' + homeId, { from: [{ collectionId: 'members' }] }); }
    // Owner removes a helper, or a helper leaves: both sides of the link go in one write.
    function removeMember(homeId, uid) { return commit([{ delete: name('homes/' + homeId + '/members/' + uid) }, { delete: name('users/' + uid + '/homes/' + homeId) }]); }
    function leaveHome(homeId) { return signIn().then(function (uid) { return removeMember(homeId, uid); }); }
    // The homes I am linked to (helper: up to many owners; owner: his own homes).
    function myHomes() { return signIn().then(function (uid) { return query('users/' + uid, { from: [{ collectionId: 'homes' }], limit: 100 }); }); }
    function saveProfile(p) {
      return signIn().then(function (uid) {
        return commit([w('users/' + uid, { name: String(p.name || '').slice(0, 60), lang: p.lang || 'en', kind: p.kind === 'owner' ? 'owner' : 'helper' }, { now: ['updatedAt'] })]);
      });
    }
    function setMyName(homeId, n) { return signIn().then(function (uid) { return commit([w('homes/' + homeId + '/members/' + uid, { name: String(n || '').slice(0, 40) }, { mask: ['name'], exists: true })]); }); }
    // Account delete (Play Store rule: in the app, no e-mail needed). No server code (the free plan has none), so the
    // client deletes, in order: every home I own with everything in it, every link I have, my person doc, my codes, and
    // finally the sign-in account itself. Each step can be repeated if the network drops half way.
    function deleteAccount() {
      return signIn().then(function (uid) {
        return myHomes().then(function (links) {
          var p = Promise.resolve();
          links.forEach(function (l) {
            p = p.then(function () {
              if (l.role !== 'owner') return leaveHome(l._id);
              var hp = 'homes/' + l._id;
              return Promise.all([listMembers(l._id), query(hp, { from: [{ collectionId: 'orders' }], limit: 500 }), query(hp, { from: [{ collectionId: 'live' }] })]).then(function (r) {
                var dels = [];
                r[0].forEach(function (m) { dels.push(name(hp + '/members/' + m._id)); if (m._id !== uid) dels.push(name('users/' + m._id + '/homes/' + l._id)); });
                r[1].forEach(function (o) { dels.push(name(hp + '/orders/' + o._id)); });
                r[2].forEach(function (x) { dels.push(name(hp + '/live/' + x._id)); });
                dels.push(name('users/' + uid + '/homes/' + l._id));
                // the member docs first (their rule reads the home), the home last, all in one commit.
                // shortcut: one commit holds max 500 writes; a home with more than ~490 orders needs a second run (orders are pruned after 30 days, so rare).
                return commit(dels.map(function (d) { return { delete: d }; }).concat([{ delete: name(hp) }]));
              });
            });
          });
          return p;
        }).then(function () {
          return query(null, { from: [{ collectionId: 'joinCodes' }], where: { fieldFilter: { field: { fieldPath: 'ownerUid' }, op: 'EQUAL', value: { stringValue: uid } } }, limit: 200 })
            .catch(function () { return []; });
        }).then(function (codes) {
          return commit(codes.map(function (c) { return { delete: name('joinCodes/' + c._id) }; }).concat([{ delete: name('users/' + uid) }]));
        }).then(token).then(function (t) {
          return http(AUTH + '/v1/accounts:delete?key=' + encodeURIComponent(opts.apiKey), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ idToken: t }) });
        }).then(function () { signOut(); return true; });
      });
    }

    // Item status lives in one small doc per section: live/kitchen (cook), live/home (maid), ...
    function getStatus(homeId, sec) { return getDoc('homes/' + homeId + '/live/' + (sec || 'kitchen')).then(function (s) { return s || { items: {} }; }); }
    // Helper or owner: item states in one section. status 'khatam' | 'kam' | null (= hai, have it).
    function setItems(homeId, sec, changes) {
      return signIn().then(function (uid) {
        var items = {}, mask = ['by'];
        Object.keys(changes).forEach(function (id) { var s = changes[id]; mask.push(fp('items', id)); if (STATUSES[s]) items[id] = s; });
        return commit([w('homes/' + homeId + '/live/' + sec, { items: items, by: uid }, { mask: mask, now: ['updatedAt'] })]);
      });
    }
    function setItemStatus(homeId, sec, id, status) { var c = {}; c[id] = status; return setItems(homeId, sec, c); }
    // Didi: send the order list. The server sets the time; rules check the per-order cap.
    function sendOrder(homeId, o) {
      return signIn().then(function (uid) {
        var id = makeId(20);
        var doc = { no: o.no || 0, k: o.k, lines: o.lines.map(function (l) { return { id: l.id, hi: l.hi || '', en: l.en || '', ne: l.ne || '', emoji: l.emoji || '', qty: l.qty, unit: l.unit, price: l.price, store: l.store }; }),
          total: o.total, status: 'sent', by: uid, sec: o.sec || 'all', note: String(o.note || '').slice(0, 500) };
        return commit([w('homes/' + homeId + '/orders/' + id, doc, { create: true, now: ['createdAt'] })]).then(function () { return id; });
      });
    }
    function listOrders(homeId, since) {
      var sq = { from: [{ collectionId: 'orders' }], orderBy: [{ field: { fieldPath: 'createdAt' }, direction: 'DESCENDING' }], limit: 40 };
      if (since) sq.where = { fieldFilter: { field: { fieldPath: 'createdAt' }, op: 'GREATER_THAN_OR_EQUAL', value: { timestampValue: new Date(since).toISOString() } } };
      return query('homes/' + homeId, sq);
    }
    // Owner: ordered / delivered / cancelled for one or more orders in one write. Delivered also sets
    // those items back to "hai". secOf(itemId) -> section id, so each item is cleared in its own doc.
    function setOrderStatus(homeId, orderIds, status, lines, secOf) {
      if (!Array.isArray(orderIds)) orderIds = [orderIds];
      return signIn().then(function (uid) {
        var ws = orderIds.map(function (id) { return w('homes/' + homeId + '/orders/' + id, { status: status }, { mask: ['status'], now: ['ownerAt'], exists: true }); });
        if (status === 'delivered' && lines && lines.length) {
          var bySec = {};
          lines.forEach(function (l) { var s = (secOf && secOf(l.id)) || 'kitchen'; (bySec[s] = bySec[s] || ['by']).push(fp('items', l.id)); });
          Object.keys(bySec).forEach(function (s) { ws.push(w('homes/' + homeId + '/live/' + s, { items: {}, by: uid }, { mask: bySec[s], now: ['updatedAt'] })); });
        }
        return commit(ws);
      });
    }
    // Owner: keep the cloud small. Deletes delivered / cancelled orders older than 30 days.
    function pruneOrders(homeId, days) {
      var before = new Date(Date.now() - (days || PRUNE_DAYS) * 864e5);
      return query('homes/' + homeId, { from: [{ collectionId: 'orders' }], where: { fieldFilter: { field: { fieldPath: 'createdAt' }, op: 'LESS_THAN', value: { timestampValue: before.toISOString() } } }, limit: 50 })
        .then(function (old) {
          var del = old.filter(function (o) { return o.status === 'delivered' || o.status === 'cancelled'; });
          if (!del.length) return 0;
          return commit(del.map(function (o) { return { delete: name('homes/' + homeId + '/orders/' + o._id) }; })).then(function () { return del.length; });
        });
    }

    return { signIn: signIn, signInWithGoogle: signInWithGoogle, signOut: signOut, signedIn: function () { return !!(sess && sess.refreshToken); }, email: function () { return sess && sess.email || ''; }, pruneOrders: pruneOrders, uid: function () { return sess && sess.uid; }, getDoc: getDoc, commit: commit, write: w, query: query, api: api,
      createHome: createHome, getHome: getHome, saveHome: saveHome, makeJoinCode: makeJoinCode, peekCode: peekCode, join: join,
      listMembers: listMembers, removeMember: removeMember, leaveHome: leaveHome, myHomes: myHomes, saveProfile: saveProfile, setMyName: setMyName, deleteAccount: deleteAccount, getStatus: getStatus, setItems: setItems, setItemStatus: setItemStatus,
      sendOrder: sendOrder, listOrders: listOrders, setOrderStatus: setOrderStatus };
  }

  // Cloud orders -> the v3 order shape logic.js counts for caps and "on the way".
  function toLocalOrders(list) {
    return (list || []).map(function (o, i) {
      var st = o.status === 'delivered' ? 'delivered' : o.status === 'cancelled' ? 'cancelled' : 'pending';
      return { no: o.no || (i + 1), k: o.k, ts: o.createdAt ? o.createdAt.getTime() : 0, lines: o.lines || [], total: o.total || 0, status: st, doneAt: null, cloudId: o._id, cloudStatus: o.status };
    });
  }

  return { ROLES: ROLES, PRUNE_DAYS: PRUNE_DAYS, CODE_RE: CODE_RE, JOIN_HOURS: JOIN_HOURS, makeCode: makeCode, makeId: makeId, normCode: normCode, parseConfig: parseConfig, joinLink: joinLink,
    parseJoin: parseJoin, enc: enc, dec: dec, encFields: encFields, decFields: decFields, fp: fp, dayField: dayField, Client: Client, toLocalOrders: toLocalOrders };
})();
if (typeof module !== 'undefined') module.exports = KaiCloud;
