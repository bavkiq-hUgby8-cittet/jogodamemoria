/* DJ Zito no jogo: os clipes do canal, pelo player oficial do YouTube.
   Já vem ligado e fica de fundo o jogo todo: começa no primeiro toque (o navegador só solta som depois de um),
   passa de uma música para outra e, quando a lista acaba, recomeça. Liga e desliga, volume, pausar e próxima. */
(function (global) {
  'use strict';
  var FAIXAS = [
    ['RIvLMtVJGAo', 'Tão Linda'], ['FW60fYNUzHE', 'Dias de Saber Lutar'], ['eivU6UzDy8s', 'Curte Aí'], ['RsgrVb6q_Ak', 'Eu Sei, Eu Sei'],
    ['lpj0fN0Tb0w', 'Nunca Esqueça'], ['AzXW1p23wAA', 'Sucesso Nacional'], ['1xuiIt9lLVo', 'Com Você'], ['P2s9SZYdUI0', 'Endless Echoes']
  ];
  var player = null, pronto = false, ligado = true, tocado = false, tocando = false, volume = 40, atual = 0;
  var falhas = 0, baixo = false, vigia = null, el = {};

  try {
    var v = parseInt(localStorage.getItem('memoria_dj_volume'), 10);
    if (v >= 0 && v <= 100) volume = v;
    if (localStorage.getItem('memoria_dj') === '0') ligado = false;
  } catch (e) { /* usa o padrão */ }

  function dizer(t) { el.faixa.textContent = t; }
  function aplicarVolume() { if (pronto) player.setVolume(Math.round(baixo ? volume * .3 : volume)); }
  var api = null;
  function carregarApi() {
    if (!api) api = pedirApi().catch(function (e) { api = null; throw e; });
    return api;
  }
  function pedirApi() {
    return new Promise(function (ok, falha) {
      if (global.YT && global.YT.Player) return ok();
      global.onYouTubeIframeAPIReady = ok;
      var s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      s.onerror = falha;
      document.head.appendChild(s);
      setTimeout(falha, 15000);
    });
  }
  function tocar(i) {
    atual = (i + FAIXAS.length) % FAIXAS.length;
    dizer(FAIXAS[atual][1]);
    if (!pronto) return;
    player.loadVideoById(FAIXAS[atual][0]);
    aplicarVolume();
    // navegador que não deixa começar sozinho: avisa em vez de ficar mudo
    clearTimeout(vigia);
    vigia = setTimeout(function () {
      if (!ligado || tocando) return;
      if (player.getPlayerState() !== 3) { dizer('Toque no play do vídeo'); return; }
      // internet lenta: espera mais um pouco e, se não sair, tenta a próxima
      dizer('Carregando…');
      vigia = setTimeout(function () { if (ligado && !tocando) aoFalhar(); }, 20000);
    }, 7000);
  }
  function proxima() { falhas = 0; tocar(atual + 1); }
  function aoMudar(ev) {
    var S = global.YT.PlayerState;
    tocando = ev.data === S.PLAYING;
    if (tocando) { falhas = 0; clearTimeout(vigia); dizer(FAIXAS[atual][1]); aplicarVolume(); if (!ligado) player.pauseVideo(); }
    if (ev.data === S.ENDED && ligado) tocar(atual + 1);
    pintar();
  }
  function aoFalhar() {
    if (!ligado) return;
    falhas += 1;
    if (falhas >= FAIXAS.length) { dizer('O YouTube não abriu aqui'); return; }
    tocar(atual + 1);
  }
  function lembrar() { try { localStorage.setItem('memoria_dj', ligado ? '1' : '0'); } catch (e) { /* vale só agora */ } }
  function ligar() {
    ligado = true;
    tocado = true;
    lembrar();
    pintar();
    if (pronto) { player.playVideo(); return; }
    dizer('Abrindo…');
    carregarApi().then(function () {
      if (player) return;
      player = new global.YT.Player('dj-video', {
        width: '100%', height: '100%', videoId: FAIXAS[atual][0],
        playerVars: { autoplay: 1, controls: 1, rel: 0, playsinline: 1, iv_load_policy: 3, origin: location.origin },
        events: {
          onReady: function () { pronto = true; el.caixa.classList.add('tocou'); aplicarVolume(); if (ligado) tocar(atual); },
          onStateChange: aoMudar, onError: aoFalhar
        }
      });
    }).catch(function () { if (!player) dizer('O YouTube não abriu aqui'); });
  }
  function desligar() { ligado = false; lembrar(); clearTimeout(vigia); if (pronto) player.pauseVideo(); pintar(); }
  function pintar() {
    el.caixa.classList.toggle('ligado', ligado);
    el.chave.setAttribute('aria-checked', ligado ? 'true' : 'false');
    el.pausa.setAttribute('aria-label', tocando ? 'Pausar' : 'Tocar');
    el.pausa.classList.toggle('tocando', tocando);
    encaixar();
  }
  // a caixa fica sempre no mesmo lugar do código (mover o player reinicia o vídeo); só acompanha a vaga da tela aberta
  function encaixar() {
    var tela = document.querySelector('.tela.ativa');
    var vaga = tela && tela.querySelector('.dj-vaga');
    if (!vaga || !el.caixa) return;
    vaga.classList.toggle('aberta', ligado);
    var r = vaga.getBoundingClientRect();
    el.caixa.style.left = r.left + 'px';
    el.caixa.style.top = r.top + 'px';
    el.caixa.style.width = r.width + 'px';
    el.caixa.style.height = r.height + 'px';
  }
  function abaixar(ms) {
    var ate = Date.now() + ms;
    if (baixo && ate < abaixar.ate) return;
    abaixar.ate = ate;
    baixo = true; aplicarVolume();
    clearTimeout(abaixar.t);
    abaixar.t = setTimeout(function () { baixo = false; aplicarVolume(); }, ms);
  }
  function iniciar() {
    el = { caixa: document.getElementById('dj'), chave: document.getElementById('dj-chave'), faixa: document.getElementById('dj-faixa'), pausa: document.getElementById('dj-pausa'), prox: document.getElementById('dj-proxima'), vol: document.getElementById('dj-volume') };
    if (!el.caixa) return;
    el.vol.value = volume;
    if (ligado) {
      dizer('Começa no primeiro toque');
      carregarApi().catch(function () {});
      var primeiro = function (ev) {
        document.removeEventListener('pointerup', primeiro, true);
        document.removeEventListener('keyup', primeiro, true);
        if (tocado || !ligado || (ev.target.closest && ev.target.closest('#dj-chave'))) return;
        ligar();
      };
      document.addEventListener('pointerup', primeiro, true);
      document.addEventListener('keyup', primeiro, true);
    }
    el.chave.addEventListener('click', function () { if (ligado) desligar(); else ligar(); });
    el.pausa.addEventListener('click', function () { if (!pronto) return; if (tocando) player.pauseVideo(); else player.playVideo(); });
    document.getElementById('dj-capa').addEventListener('click', function () { if (!tocado) ligar(); else if (pronto) player.playVideo(); });
    el.prox.addEventListener('click', proxima);
    el.vol.addEventListener('input', function () {
      volume = parseInt(el.vol.value, 10) || 0; baixo = false; aplicarVolume();
      try { localStorage.setItem('memoria_dj_volume', String(volume)); } catch (e) { /* vale só agora */ }
    });
    global.addEventListener('resize', encaixar);
    global.addEventListener('scroll', encaixar, true);
    setInterval(encaixar, 700);
    pintar();
  }
  global.DjZito = { iniciar: iniciar, encaixar: encaixar, abaixar: abaixar, ligado: function () { return ligado; }, _estado: function () { return { ligado: ligado, tocando: tocando, atual: atual, volume: volume, tempo: pronto && player.getCurrentTime ? player.getCurrentTime() : 0 }; } };
})(window);
