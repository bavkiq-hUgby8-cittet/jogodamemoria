/* A foto do par, bem grande na TV.
   As fotos da partida vão pequenas para o banco, para o celular abrir rápido. A versão grande de cada uma
   fica guardada só no navegador onde a foto foi escolhida; sem ela, a TV amplia a pequena. */
(function (global) {
  'use strict';
  var LADO = 1920, LIMITE = 200;
  var memoria = {}, banco = null;

  // chave curta a partir do endereço da foto pequena, que é igual em toda a partida
  function chave(url) {
    var a = 5381, b = 52711;
    for (var i = 0; i < url.length; i++) { var c = url.charCodeAt(i); a = (a * 33 ^ c) >>> 0; b = (b * 31 + c) >>> 0; }
    return url.length + '-' + a.toString(36) + '-' + b.toString(36);
  }
  function abrirBanco() {
    if (!banco) banco = new Promise(function (ok, falha) {
      var p = global.indexedDB.open('memoria_fotos', 1);
      p.onupgradeneeded = function () { p.result.createObjectStore('fotos', { keyPath: 'id' }).createIndex('em', 'em'); };
      p.onsuccess = function () { ok(p.result); };
      p.onerror = function () { falha(p.error); };
    });
    return banco;
  }
  function pedir(modo, fn) {
    return abrirBanco().then(function (db) {
      return new Promise(function (ok, falha) {
        var t = db.transaction('fotos', modo), r = fn(t.objectStore('fotos'));
        t.oncomplete = function () { ok(r && r.result); };
        t.onerror = t.onabort = function () { falha(t.error); };
      });
    });
  }
  async function guardar(url, file) {
    try {
      var blob = await Memoria.redimensionarImagem(file, LADO, LADO, .84), id = chave(url);
      memoria[id] = blob;
      await pedir('readwrite', function (s) { return s.put({ id: id, em: Date.now(), blob: blob }); });
      var n = await pedir('readonly', function (s) { return s.count(); });
      if (n > LIMITE) await pedir('readwrite', function (s) {
        var sobra = n - LIMITE;
        s.index('em').openCursor().onsuccess = function (ev) {
          var c = ev.target.result;
          if (c && sobra-- > 0) { c.delete(); c.continue(); }
        };
      });
    } catch (e) { /* sem espaço ou janela anônima: vale a da memória, ou a pequena */ }
  }
  async function ler(url) {
    var id = chave(url);
    if (memoria[id]) return memoria[id];
    try {
      var achou = await pedir('readonly', function (s) { return s.get(id); });
      return achou ? achou.blob : null;
    } catch (e) { return null; }
  }
  function limpar() { memoria = {}; return pedir('readwrite', function (s) { return s.clear(); }).catch(function () {}); }

  /* ---------- a foto aberta ---------- */
  // op: { src, de (elemento de onde a foto sai), jogador, ms, aoFechar(pulou) }. Devolve { fechar(pulou), destruir() }
  function abrir(op) {
    var calmo = Memoria.prefereMenosMovimento(), aberta = true, grande = null;
    var caixa = document.createElement('div');
    caixa.className = 'foto-grande';
    caixa.innerHTML = '<div class="fg-quadro"><img alt="Foto do par"></div><div class="fg-legenda"><p><strong></strong> achou este par!</p></div><p class="fg-pular">Toque para pular</p><i class="fg-tempo"></i>';
    var quadro = caixa.firstChild, img = quadro.firstChild, legenda = caixa.children[1];
    legenda.insertBefore(Memoria.fotoDe(op.jogador, 'fg-rosto'), legenda.firstChild);
    legenda.querySelector('strong').textContent = op.jogador.nome || 'Jogador';
    caixa.querySelector('.fg-tempo').style.animationDuration = op.ms + 'ms';

    function medir() { if (img.naturalWidth) quadro.style.setProperty('--r', String(img.naturalWidth / img.naturalHeight)); }
    img.addEventListener('load', medir);
    img.src = op.src;
    if (op.de && op.de.naturalWidth) quadro.style.setProperty('--r', String(op.de.naturalWidth / op.de.naturalHeight));
    document.body.appendChild(caixa);
    ler(op.src).then(function (blob) {
      if (!blob || !aberta) return;
      var url = grande = URL.createObjectURL(blob), nova = new Image();
      nova.src = url;
      return nova.decode().then(function () { if (aberta) img.src = url; });
    }).catch(function () { /* fica a pequena */ });

    if (!calmo && op.de) {
      var de = op.de.getBoundingClientRect(), r = quadro.getBoundingClientRect();
      quadro.animate([
        { transform: 'translate(' + (de.left + de.width / 2 - r.left - r.width / 2) + 'px,' + (de.top + de.height / 2 - r.top - r.height / 2) + 'px) scale(' + Math.max(.05, de.width / r.width) + ') rotate(-7deg)' },
        { transform: 'none' }
      ], { duration: 750, easing: 'cubic-bezier(.25, 1.15, .4, 1)' });
    }

    var relogio = setTimeout(function () { fechar(false); }, op.ms);
    function tecla(ev) {
      if (['Enter', ' ', 'Escape', 'Backspace', 'GoBack'].indexOf(ev.key) < 0) return;
      ev.preventDefault();
      fechar(true);
    }
    caixa.addEventListener('click', function () { fechar(true); });
    document.addEventListener('keydown', tecla, true);

    function soltar() {
      aberta = false;
      clearTimeout(relogio);
      document.removeEventListener('keydown', tecla, true);
    }
    function sumir() { caixa.remove(); if (grande) URL.revokeObjectURL(grande); }
    // a foto encolhe até a linha de quem acertou no placar
    function fechar(pulou) {
      if (!aberta) return;
      soltar();
      caixa.classList.add('saindo');
      var para = op.para && op.para();
      if (!calmo && para) {
        var a = para.getBoundingClientRect(), r = quadro.getBoundingClientRect();
        quadro.animate([
          { transform: 'none', opacity: 1 },
          { transform: 'translate(' + (a.left + a.width / 2 - r.left - r.width / 2) + 'px,' + (a.top + a.height / 2 - r.top - r.height / 2) + 'px) scale(' + a.width / r.width + ')', opacity: .85 }
        ], { duration: 600, easing: 'cubic-bezier(.5, 0, .3, 1)', fill: 'forwards' });
      }
      setTimeout(sumir, calmo ? 0 : 600);
      op.aoFechar(pulou);
    }
    return { fechar: fechar, destruir: function () { if (aberta) soltar(); sumir(); } };
  }

  global.FotoGrande = { guardar: guardar, limpar: limpar, abrir: abrir, _ler: ler };
})(window);
