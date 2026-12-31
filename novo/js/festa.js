/* Festa: fogos, confete e os sons do jogo (feitos na hora, sem arquivo de áudio). */
(function (global) {
  'use strict';
  var CORES = ['#ffb42e', '#ff5a45', '#6ea6ea', '#f8f4e9', '#16a36f', '#ffd98a'];
  var tela = null, ctx = null, pecas = [], rodando = false, ultimo = 0, fogosAte = 0, proximoFogo = 0;

  function calmo() { return global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches; }
  function sorte(a, b) { return a + Math.random() * (b - a); }
  function cor() { return CORES[Math.floor(Math.random() * CORES.length)]; }

  function preparar() {
    if (!tela) {
      tela = document.createElement('canvas');
      tela.id = 'ceu';
      tela.setAttribute('aria-hidden', 'true');
      document.body.appendChild(tela);
      ctx = tela.getContext('2d');
      global.addEventListener('resize', medir);
    }
    medir();
  }
  function medir() {
    // resolução contida: na TV 4K o canvas não precisa de todos os pontos
    var e = Math.min(1, 1600 / Math.max(1, global.innerWidth));
    tela.width = Math.round(global.innerWidth * e);
    tela.height = Math.round(global.innerHeight * e);
  }
  function rodar() {
    if (rodando) return;
    rodando = true;
    ultimo = performance.now();
    requestAnimationFrame(passo);
  }
  function passo(agora) {
    var dt = Math.min(.05, (agora - ultimo) / 1000);
    ultimo = agora;
    var L = tela.width, A = tela.height;
    ctx.clearRect(0, 0, L, A);
    if (agora < fogosAte && agora > proximoFogo) {
      proximoFogo = agora + sorte(260, 720);
      foguete(sorte(L * .08, L * .92), sorte(A * .1, A * .42));
    }
    var vivas = [];
    for (var i = 0; i < pecas.length; i++) {
      var p = pecas[i];
      p.v += dt;
      if (p.v < 0) { vivas.push(p); continue; }
      if (p.t === 'foguete') {
        var k = Math.min(1, p.v / p.dura);
        var y = A + (p.y1 - A) * (1 - Math.pow(1 - k, 2.2));
        ctx.globalAlpha = 1; ctx.fillStyle = '#ffe9b8';
        ctx.fillRect(p.x - 1.5, y, 3, A * .03 * (1 - k) + 4);
        if (k >= 1) { estouro(vivas, p.x, p.y1); continue; }
      } else if (p.t === 'faisca') {
        if (p.v > p.dura) continue;
        p.vx *= Math.pow(.18, dt); p.vy = p.vy * Math.pow(.18, dt) + A * .1 * dt;
        var ox = p.x, oy = p.y;
        p.x += p.vx * dt; p.y += p.vy * dt;
        ctx.globalAlpha = Math.max(0, 1 - Math.pow(p.v / p.dura, 2));
        ctx.strokeStyle = p.c; ctx.lineWidth = p.r; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(ox - p.vx * .018, oy - p.vy * .018); ctx.lineTo(p.x, p.y); ctx.stroke();
      } else {
        if (p.y > A + 30) continue;
        p.vy = Math.min(p.vy + A * .5 * dt, p.lim); p.vx *= Math.pow(.4, dt);
        p.x += (p.vx + Math.sin(p.v * p.f + p.g) * p.o) * dt; p.y += p.vy * dt; p.a += p.w * dt;
        ctx.globalAlpha = 1; ctx.fillStyle = p.c;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.scale(1, Math.cos(p.v * p.f * 1.7 + p.g));
        ctx.fillRect(-p.r, -p.r * .6, p.r * 2, p.r * 1.2); ctx.restore();
      }
      vivas.push(p);
    }
    pecas = vivas;
    if (pecas.length || agora < fogosAte) requestAnimationFrame(passo);
    else { rodando = false; ctx.clearRect(0, 0, L, A); }
  }
  function foguete(x, y1) { pecas.push({ t: 'foguete', x: x, y1: y1, v: 0, dura: sorte(.6, .9) }); }
  function estouro(lista, x, y) {
    var c = cor(), c2 = cor(), n = 54, forca = sorte(.3, .48) * tela.height;
    for (var i = 0; i < n; i++) {
      var a = Math.PI * 2 * i / n + sorte(-.05, .05), f = forca * (i % 3 ? 1 : .55) * sorte(.85, 1.1);
      lista.push({ t: 'faisca', x: x, y: y, vx: Math.cos(a) * f, vy: Math.sin(a) * f, v: 0, dura: sorte(.9, 1.7), c: i % 3 ? c : c2, r: Math.max(1.6, tela.height / 420) });
    }
    if (Sons.ligado() && Sons.pronto()) Sons.estouro();
  }

  // confete saindo de um ponto (0 a 1 da tela) ou caindo do alto
  function confete(op) {
    op = op || {};
    if (calmo()) return;
    preparar();
    var n = op.quantos || 90, L = tela.width, A = tela.height, base = A / 130;
    for (var i = 0; i < n; i++) {
      var p = { t: 'papel', c: cor(), r: sorte(base * .7, base * 1.5), a: sorte(0, 6), w: sorte(-7, 7), f: sorte(2, 5), g: sorte(0, 6), o: sorte(10, A * .06), lim: sorte(A * .2, A * .42) };
      if (op.x == null) { p.x = sorte(0, L); p.y = sorte(-A * .5, -10); p.vx = 0; p.vy = A * .2; p.v = 0; }
      else { var a = sorte(-Math.PI * .95, -Math.PI * .05), f = sorte(.3, .95) * A; p.x = op.x * L; p.y = op.y * A; p.vx = Math.cos(a) * f; p.vy = Math.sin(a) * f; p.v = 0; }
      pecas.push(p);
    }
    rodar();
  }
  function fogos(ms) {
    if (calmo()) return;
    preparar();
    fogosAte = performance.now() + ms;
    proximoFogo = 0;
    rodar();
  }
  function parar() { fogosAte = 0; pecas = []; }

  /* ---------- sons ---------- */
  var ac = null, saida = null, ativo = true;
  try { ativo = localStorage.getItem('memoria_sons') !== '0'; } catch (e) { /* segue ligado */ }
  function motor() {
    if (!ac) {
      var AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return null;
      ac = new AC(); saida = ac.createGain(); saida.gain.value = .5; saida.connect(ac.destination);
    }
    if (ac.state === 'suspended') ac.resume().catch(function () {});
    return ac;
  }
  function nota(f, quando, dura, tipo, vol) {
    var t = ac.currentTime + quando, o = ac.createOscillator(), g = ac.createGain();
    o.type = tipo || 'triangle'; o.frequency.value = f;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol || .25, t + .012); g.gain.exponentialRampToValueAtTime(.0008, t + dura);
    o.connect(g); g.connect(saida); o.start(t); o.stop(t + dura + .05);
  }
  function chiado(quando, dura, freq, vol, q) {
    var t = ac.currentTime + quando, n = Math.floor(ac.sampleRate * dura), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2);
    var s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = b; fl.type = 'bandpass'; fl.frequency.value = freq; fl.Q.value = q || .8; g.gain.value = vol;
    s.connect(fl); fl.connect(g); g.connect(saida); s.start(t);
  }
  function se(fn, ms) { return function () { if (ativo && ms && global.DjZito) global.DjZito.abaixar(ms); if (ativo && motor() && ac.state !== 'closed') try { fn.apply(null, arguments); } catch (e) { /* sem som */ } }; }
  var Sons = {
    ligado: function () { return ativo; },
    pronto: function () { return !!ac && ac.state === 'running'; },
    alternar: function () { ativo = !ativo; try { localStorage.setItem('memoria_sons', ativo ? '1' : '0'); } catch (e) { /* vale só agora */ } return ativo; },
    acordar: function () { motor(); },
    virar: se(function () { chiado(0, .07, 2600, .5, 1.2); nota(1250, .03, .07, 'sine', .1); }),
    acerto: se(function () { [523, 659, 784, 1047].forEach(function (f, i) { nota(f, i * .08, .45, 'triangle', .26); }); }, 1300),
    erro: se(function () { nota(233, 0, .22, 'triangle', .25); nota(185, .16, .35, 'triangle', .25); }, 1000),
    tempo: se(function () { nota(440, 0, .12, 'square', .07); nota(330, .14, .25, 'square', .07); }, 1000),
    estouro: se(function () { chiado(0, .5, 420, .35, .5); chiado(.08, .5, 3200, .08, .6); }),
    // rufar de tambor, fanfarra e palmas
    vitoria: se(function () {
      for (var i = 0; i < 26; i++) chiado(i * .062, .09, 260, .18 + i * .018, .7);
      var t = 1.7;
      [[523, 0, .2], [523, .2, .14], [523, .34, .14], [659, .5, .3], [784, .82, .3], [1047, 1.14, 1.1]].forEach(function (n) {
        nota(n[0], t + n[1], n[2] + .15, 'sawtooth', .13); nota(n[0] / 2, t + n[1], n[2] + .15, 'triangle', .2); nota(n[0] * 1.26, t + n[1], n[2] + .12, 'triangle', .1);
      });
      for (var p = 0; p < 90; p++) chiado(2.7 + Math.random() * 3.2, .045, 1100 + Math.random() * 1300, .16, 1.6);
    }, 6500)
  };
  global.Festa = { confete: confete, fogos: fogos, parar: parar, calmo: calmo };
  global.Sons = Sons;
})(window);
