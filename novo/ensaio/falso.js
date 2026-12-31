/* Banco de mentira para o ensaio: mesma interface do Firebase, tudo na memória da página de cima. */
(function () {
  var top = window.parent, B = top.__banco || (top.__banco = { raiz: {}, ouv: [] });
  var loja = {};
  try { Object.defineProperty(window, 'localStorage', { value: { getItem: function (k) { return k in loja ? loja[k] : null; }, setItem: function (k, v) { loja[k] = String(v); }, removeItem: function (k) { delete loja[k]; } } }); } catch (e) {}
  function ps(p) { return String(p || '').split('/').filter(Boolean); }
  function c(v) { return v == null ? null : JSON.parse(JSON.stringify(v)); }
  function limpo(v) { if (v == null) return null; if (typeof v !== 'object') return v; if (Array.isArray(v)) return v.length ? v.map(limpo) : null; var o = {}, n = 0; Object.keys(v).forEach(function (k) { var y = limpo(v[k]); if (y !== null) { o[k] = y; n++; } }); return n ? o : null; }
  function ler(p) { var x = B.raiz; ps(p).forEach(function (k) { x = x == null ? null : x[k]; }); return x == null ? null : x; }
  function por(p, v) { var a = ps(p), x = B.raiz; v = limpo(c(v)); if (!a.length) { B.raiz = v || {}; return; } a.slice(0, -1).forEach(function (k) { if (x[k] == null || typeof x[k] !== 'object') x[k] = {}; x = x[k]; }); if (v === null) delete x[a[a.length - 1]]; else x[a[a.length - 1]] = v; }
  function avisa() { B.ouv.slice().forEach(function (o) { var v = o.p === '.info/connected' ? true : ler(o.p), s = JSON.stringify(v); if (s === o.u) return; o.u = s; setTimeout(function () { if (B.ouv.indexOf(o) >= 0) o.cb(new Snap(o.p, v)); }, 25); }); }
  function Snap(p, v) { this.p = p; this.v = c(v); this.key = ps(p).pop(); this.ref = new Ref(p); }
  Snap.prototype = { val: function () { return this.v; }, exists: function () { return this.v !== null; }, forEach: function (f) { var s = this; Object.keys(this.v || {}).forEach(function (k) { f(new Snap(s.p + '/' + k, s.v[k])); }); } };
  var espera = function (x) { return new Promise(function (ok) { setTimeout(function () { ok(x); }, 30); }); };
  function Ref(p) { this.p = p; this.key = ps(p).pop(); }
  Ref.prototype = {
    on: function (e, cb) { B.ouv.push({ p: this.p, cb: cb, u: undefined }); avisa(); }, off: function (e, cb) { var p = this.p; B.ouv = B.ouv.filter(function (o) { return !(o.p === p && o.cb === cb); }); },
    once: function () { return espera(new Snap(this.p, ler(this.p))); }, set: function (v) { por(this.p, v); avisa(); return espera(); }, remove: function () { return this.set(null); },
    update: function (o) { var s = this; Object.keys(o).forEach(function (k) { por(s.p + '/' + k, o[k]); }); avisa(); return espera(); },
    push: function () { return new Ref(this.p + '/' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)); },
    transaction: function (f) { var r = f(c(ler(this.p))); if (r === undefined) return espera({ committed: false, snapshot: new Snap(this.p, ler(this.p)) }); por(this.p, r); avisa(); return espera({ committed: true, snapshot: new Snap(this.p, ler(this.p)) }); }
  };
  window.firebase = { apps: [], initializeApp: function () { this.apps.push(1); }, database: function () { return { ref: function (p) { return new Ref(p); } }; }, storage: function () { return { ref: function () { return { listAll: function () { return Promise.reject(new Error('sem')); } }; } }; } };
})();
