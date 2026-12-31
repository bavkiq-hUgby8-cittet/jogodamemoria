(function () {
  'use strict';

  var database = null;
  var storage = null;
  var partidaId = null;
  var meuJogadorId = null;
  var minhaFotoUrl = null;
  var partidaAtual = null;
  var tabuleiroAtual = null;
  var jogadaAtual = null;
  var jogadoresAtuais = {};
  var ouvintes = [];
  var ouvinteVagas = null;
  var relogio = null;
  var bloqueioClique = false;
  var processandoTempo = false;
  var processandoResolucao = false;
  var fimMostrado = false;
  var vistoParChave = '';
  var vistoParEm = 0;
  var ultimaChave = '';
  var paresAntes = {};
  var paresMarcou = {};
  var fimAgendado = null;
  var fimEm = 0;
  // enquanto a foto do par está grande na TV, ninguém vira carta
  var fotoChave = null;
  var fotoAte = 0;
  var soltaEm = null;

  function mostrarErro(titulo, texto) {
    document.getElementById('erro-titulo').textContent = titulo;
    document.getElementById('erro-texto').textContent = texto;
    mostrarTela('tela-erro');
  }

  function mostrarTela(telaId) {
    var telas = document.querySelectorAll('.tela');
    for (var i = 0; i < telas.length; i++) {
      var ativa = telas[i].id === telaId;
      telas[i].classList.toggle('ativa', ativa);
    }
    window.scrollTo(0, 0);
  }

  function pararOuvintes() {
    ouvintes.forEach(function (parar) { parar(); });
    ouvintes = [];
    if (ouvinteVagas) {
      ouvinteVagas();
      ouvinteVagas = null;
    }
    if (relogio) clearInterval(relogio);
    relogio = null;
  }

  function observarVagas() {
    if (ouvinteVagas) ouvinteVagas();
    var ref = database.ref('jogadores');
    var tratar = function (snap) {
      var count = Memoria.jogadoresDaPartida(snap, partidaId).length;
      var info = document.getElementById('vagas-info');
      var botao = document.getElementById('btn-entrar');
      if (!info) return;
      if (count >= 6) {
        info.textContent = 'Partida lotada. As 6 vagas estão ocupadas.';
        if (botao) botao.disabled = true;
      } else {
        info.textContent = count + ' de 6 vagas ocupadas';
        verificarFormulario();
      }
    };
    ref.on('value', tratar);
    ouvinteVagas = function () { ref.off('value', tratar); };
  }

  function verificarFormulario() {
    var nome = document.getElementById('input-nome').value.trim();
    var info = document.getElementById('vagas-info');
    var lotado = info && info.textContent.indexOf('lotada') !== -1;
    document.getElementById('btn-entrar').disabled = lotado || nome.length < 2;
  }

  async function handleFotoUpload(evento) {
    var file = evento.target.files && evento.target.files[0];
    evento.target.value = '';
    if (!file) return;
    var preview = document.getElementById('foto-preview');
    preview.innerHTML = '<div class="loader"></div>';
    try {
      var guardada = await Memoria.guardarFoto(storage, file, 'jogadores', 240, 240);
      minhaFotoUrl = guardada.url;
      preview.innerHTML = '';
      var img = document.createElement('img');
      img.src = minhaFotoUrl;
      img.alt = 'Sua foto';
      preview.appendChild(img);
      preview.classList.add('pronta');
    } catch (error) {
      console.error(error);
      minhaFotoUrl = null;
      preview.innerHTML = '<span class="placeholder">Sua foto</span>';
      preview.classList.remove('pronta');
      Memoria.mostrarToast(error.message === 'formato'
        ? 'Não consegui abrir essa foto. Use JPG ou PNG, ou entre sem foto.'
        : Memoria.mensagemErro(error));
    }
    verificarFormulario();
  }

  async function entrarNoJogo() {
    var nome = document.getElementById('input-nome').value.trim();
    if (nome.length < 2) return;
    var botao = document.getElementById('btn-entrar');
    botao.disabled = true;
    botao.textContent = 'Entrando…';
    try {
      var ativos = await Memoria.listarJogadoresAtivos(database, partidaId);
      if (ativos.length >= 6) {
        Memoria.mostrarToast('Partida lotada. Todas as vagas foram preenchidas.');
        botao.disabled = false;
        botao.textContent = 'Entrar no jogo';
        return;
      }
      var ref = database.ref('jogadores').push();
      meuJogadorId = ref.key;
      await ref.set({
        partidaId: partidaId,
        nome: nome,
        foto: minhaFotoUrl || null,
        pares: 0,
        ordem: ativos.length,
        ativo: true
      });
      localStorage.setItem('jogador_' + partidaId, meuJogadorId);
      iniciarListeners();
    } catch (error) {
      console.error(error);
      meuJogadorId = null;
      Memoria.mostrarToast(Memoria.mensagemErro(error));
      botao.disabled = false;
      botao.textContent = 'Entrar no jogo';
    }
  }

  function iniciarListeners() {
    pararOuvintes();
    var partidaRef = database.ref('partidas/' + partidaId);
    var aoPartida = function (snap) { aplicarPartida(snap.val()); };
    partidaRef.on('value', aoPartida);
    ouvintes.push(function () { partidaRef.off('value', aoPartida); });

    var jogadoresRef = database.ref('jogadores');
    var aoJogadores = function (snap) {
      jogadoresAtuais = {};
      Memoria.jogadoresDaPartida(snap, partidaId).forEach(function (jogador) {
        jogadoresAtuais[jogador.id] = jogador;
      });
      atualizarJogadoresProntos();
      atualizarPlacar();
      atualizarMeusPares();
      if (partidaAtual && partidaAtual.jogando && !partidaAtual.finalizada) atualizarVezOutro();
    };
    jogadoresRef.on('value', aoJogadores);
    ouvintes.push(function () { jogadoresRef.off('value', aoJogadores); });

    var tabRef = database.ref('tabuleiro/' + partidaId);
    var aoTab = function (snap) {
      tabuleiroAtual = snap.val();
      if (minhaVez()) renderizarMeuTabuleiro();
    };
    tabRef.on('value', aoTab);
    ouvintes.push(function () { tabRef.off('value', aoTab); });

    var jogadaRef = database.ref('jogada_atual/' + partidaId);
    var aoJogada = function (snap) {
      jogadaAtual = snap.val();
      notarFoto();
      if (minhaVez()) {
        aplicarViradas();
        atualizarCartasViradasDisplay(Memoria.comoLista(jogadaAtual && jogadaAtual.cartasViradas).length);
      }
      vigiarTempo();
    };
    jogadaRef.on('value', aoJogada);
    ouvintes.push(function () { jogadaRef.off('value', aoJogada); });

    var ultimaRef = database.ref('ultima_jogada/' + partidaId);
    var aoUltima = function (snap) { reagirUltimaJogada(snap.val()); };
    ultimaRef.on('value', aoUltima);
    ouvintes.push(function () { ultimaRef.off('value', aoUltima); });

    relogio = setInterval(function () {
      atualizarTextoTimer();
      vigiarTempo();
    }, 400);
  }

  function aplicarPartida(partida) {
    if (!partida) {
      mostrarErro('Partida não encontrada', 'Peça ao operador para gerar um novo QR code.');
      return;
    }
    if (!partida.ativa) {
      mostrarErro('Partida encerrada', 'O operador encerrou esta partida.');
      return;
    }
    partidaAtual = partida;
    var nome2 = document.getElementById('partida-nome-2');
    if (nome2) nome2.textContent = partida.nome || '';
    if (!meuJogadorId) return;
    if (partida.finalizada) {
      // quem fez o último par vê o acerto antes da festa
      if (!fimEm) { fimEm = Date.now() + 2300; agendarFim(); }
      return;
    }
    clearTimeout(fimAgendado);
    fimEm = 0;
    fimMostrado = false;
    if (partida.jogando) verificarVez();
    else {
      mostrarTela('tela-aguardando');
      atualizarInfoPartida();
    }
  }

  // a festa do celular espera a foto do último par sair da TV e o nome de quem ganhou aparecer lá
  function agendarFim() {
    if (!fimEm || fimMostrado) return;
    clearTimeout(fimAgendado);
    var quando = jogadaAtual && jogadaAtual.foto && jogadaAtual.encerrada ? Math.max(fimEm, fotoAte + 4000) : fimEm;
    fimAgendado = setTimeout(mostrarFimDeJogo, Math.max(0, quando - Date.now()));
  }

  function notarFoto() {
    var j = jogadaAtual;
    var chave = j && j.foto ? j.foto + ':' + j.fotoMs : '';
    var primeira = fotoChave === null;
    if (chave === fotoChave) return;
    fotoChave = chave;
    if (!chave || primeira) return; // ao abrir a página, a foto já passou
    // conta a partir de agora, para não depender do relógio da TV
    fotoAte = Date.now() + Math.min(j.fotoMs || 0, 8000);
    if (!j.encerrada) fotoAte = Math.min(fotoAte, j.inicioJogada || 0);
    clearTimeout(soltaEm);
    soltaEm = setTimeout(pintarTrava, Math.max(0, fotoAte - Date.now()) + 20);
    pintarTrava();
    agendarFim();
  }

  function travado() { return Date.now() < fotoAte; }

  function pintarTrava() {
    document.getElementById('tabuleiro').classList.toggle('pausado', travado());
    atualizarCartasViradasDisplay(Memoria.comoLista(jogadaAtual && jogadaAtual.cartasViradas).length);
    atualizarTextoTimer();
  }

  function minhaVez() {
    return !!(partidaAtual && partidaAtual.jogando && !partidaAtual.finalizada && partidaAtual.vezDoJogador === meuJogadorId);
  }

  function atualizarInfoPartida() {
    var info = document.getElementById('partida-info-box');
    if (!info || !partidaAtual) return;
    info.replaceChildren();
    [
      [String(partidaAtual.totalPares || 0), 'pares'],
      [(partidaAtual.tempoPorJogada || 10) + ' s', 'por jogada'],
      [Memoria.nomeNivel(partidaAtual.nivel), 'nível']
    ].forEach(function (item) {
      var box = document.createElement('div');
      box.className = 'info-item';
      box.innerHTML = '<div class="info-value"></div><div class="info-label"></div>';
      box.querySelector('.info-value').textContent = item[0];
      box.querySelector('.info-label').textContent = item[1];
      info.appendChild(box);
    });
  }

  function atualizarJogadoresProntos() {
    var container = document.getElementById('jogadores-prontos');
    if (!container) return;
    container.querySelectorAll('[data-id]').forEach(function (el) { if (!jogadoresAtuais[el.dataset.id]) el.remove(); });
    Object.keys(jogadoresAtuais).forEach(function (id) {
      if (container.querySelector('[data-id="' + id + '"]')) return;
      var jogador = jogadoresAtuais[id];
      var item = document.createElement('div');
      item.className = 'jogador-item' + (id === meuJogadorId ? ' eu' : '');
      item.dataset.id = id;
      var nome = document.createElement('span');
      nome.className = 'jogador-nome';
      nome.textContent = id === meuJogadorId ? 'Você' : (jogador.nome || 'Jogador');
      item.appendChild(Memoria.fotoDe(jogador, 'jogador-foto-mini'));
      item.appendChild(nome);
      container.appendChild(item);
    });
  }

  function verificarVez() {
    if (!partidaAtual || !partidaAtual.jogando || partidaAtual.finalizada) return;
    if (minhaVez()) {
      mostrarTela('tela-jogando');
      renderizarMeuTabuleiro();
      atualizarMeusPares();
      atualizarTextoTimer();
      Memoria.anunciar('Sua vez.');
    } else {
      mostrarTela('tela-vez-outro');
      atualizarVezOutro();
      atualizarPlacar();
    }
  }

  function atualizarVezOutro() {
    var container = document.getElementById('vez-jogador-card');
    if (!container || !partidaAtual) return;
    var jogadorId = partidaAtual.vezDoJogador;
    var jogador = jogadoresAtuais[jogadorId];
    if (!jogador) return;
    if (container.dataset.jogador !== jogadorId || !document.getElementById('vez-timer-outro')) {
      container.dataset.jogador = jogadorId || '';
      var lado = document.createElement('div');
      lado.innerHTML = '<div class="vez-rotulo">Vez de</div><div class="vez-nome-grande"></div><div class="vez-timer-grande" id="vez-timer-outro">--</div>';
      lado.querySelector('.vez-nome-grande').textContent = jogador.nome || 'Jogador';
      container.replaceChildren(Memoria.fotoDe(jogador, 'vez-foto-grande'), lado);
    }
    atualizarTextoTimer();
  }

  function linhaDoPlacar(linha, final) {
    var jogador = linha.jogador;
    var item = document.createElement('div');
    item.className = 'placar-item' + (jogador.id === meuJogadorId ? ' eu' : '') + (final && linha.lugar === 1 ? ' vence' : '');
    item.innerHTML = '<div class="placar-pos"></div><div class="placar-nome"></div><div class="placar-pares"></div>';
    item.querySelector('.placar-pos').textContent = linha.lugar + 'º';
    item.querySelector('.placar-nome').textContent = jogador.id === meuJogadorId ? 'Você' : (jogador.nome || 'Jogador');
    item.querySelector('.placar-pares').textContent = String(linha.pares);
    item.insertBefore(Memoria.fotoDe(jogador, 'placar-foto'), item.children[1]);
    return item;
  }

  function atualizarPlacar() {
    var container = document.getElementById('placar-lista');
    if (!container) return;
    var lista = Memoria.classificar(Object.keys(jogadoresAtuais).map(function (id) { return jogadoresAtuais[id]; }));
    container.replaceChildren();
    lista.forEach(function (linha) {
      var item = linhaDoPlacar(linha);
      var id = linha.jogador.id;
      if (paresAntes[id] != null && linha.pares > paresAntes[id]) paresMarcou[id] = Date.now();
      if (Date.now() - (paresMarcou[id] || 0) < 900) item.classList.add('marcou');
      paresAntes[id] = linha.pares;
      container.appendChild(item);
    });
  }

  function atualizarTextoTimer() {
    if (!partidaAtual || !jogadaAtual) return;
    var total = partidaAtual.tempoPorJogada || 10;
    var restante = Math.min(total, Memoria.tempoRestante(jogadaAtual, total));
    ['jogo-timer', 'vez-timer-outro'].forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      el.textContent = restante + (id === 'jogo-timer' ? '' : ' s');
      el.classList.toggle('baixo', restante <= 3);
    });
    document.getElementById('barra-tempo').style.transform = 'scaleX(' + restante / total + ')';
  }

  function assinaturaTabuleiro() {
    if (!tabuleiroAtual || !tabuleiroAtual.posicoes || !partidaAtual) return '';
    return (partidaAtual.nivel || '') + '|' + tabuleiroAtual.posicoes.join(',');
  }

  function renderizarMeuTabuleiro() {
    var container = document.getElementById('tabuleiro');
    if (!container || !tabuleiroAtual || !tabuleiroAtual.posicoes || !partidaAtual) return;
    var assinatura = assinaturaTabuleiro();
    if (container.dataset.assinatura !== assinatura) {
      container.dataset.assinatura = assinatura;
      container.className = 'tabuleiro ' + (partidaAtual.nivel || 'facil') + (travado() ? ' pausado' : '');
      container.replaceChildren();
      tabuleiroAtual.posicoes.forEach(function (cartaId, idx) {
        var carta = tabuleiroAtual.cartas[cartaId];
        if (!carta) return;
        var botao = document.createElement('button');
        botao.type = 'button';
        botao.className = 'carta';
        botao.dataset.carta = cartaId;
        botao.dataset.posicao = String(idx);
        var inner = document.createElement('div');
        inner.className = 'carta-inner';
        var verso = document.createElement('div');
        verso.className = 'carta-verso';
        var frente = document.createElement('div');
        frente.className = 'carta-frente';
        var img = document.createElement('img');
        img.alt = '';
        img.src = Memoria.urlDaCarta(carta, partidaAtual.fotos);
        img.addEventListener('error', function () {
          frente.classList.add('sem-foto');
          frente.textContent = 'Foto indisponível';
          img.remove();
        });
        frente.appendChild(img);
        inner.appendChild(verso);
        inner.appendChild(frente);
        botao.appendChild(inner);
        botao.addEventListener('click', function () { clicarCarta(idx); });
        container.appendChild(botao);
      });
    }
    container.querySelectorAll('.carta').forEach(function (botao) {
      var carta = tabuleiroAtual.cartas[botao.dataset.carta];
      var achada = !!(carta && carta.encontrada);
      botao.classList.toggle('encontrada', achada);
      if (achada) botao.setAttribute('aria-label', 'Par já encontrado');
    });
    aplicarViradas();
    atualizarCartasViradasDisplay(Memoria.comoLista(jogadaAtual && jogadaAtual.cartasViradas).length);
  }

  function aplicarViradas() {
    var posicoes = Memoria.comoLista(jogadaAtual && jogadaAtual.cartasViradas);
    var set = {};
    posicoes.forEach(function (pos) { set[pos] = true; });
    document.querySelectorAll('#tabuleiro .carta').forEach(function (carta) {
      var idx = carta.dataset.posicao;
      var encontrada = carta.classList.contains('encontrada');
      var virada = encontrada || !!set[idx];
      carta.classList.toggle('virada', virada);
      if (!encontrada) {
        carta.setAttribute('aria-label', virada ? 'Carta virada' : 'Carta virada para baixo');
      }
    });
  }

  function atualizarMeusPares() {
    var eu = jogadoresAtuais[meuJogadorId];
    var el = document.getElementById('meus-pares');
    var n = eu ? (eu.pares || 0) : 0;
    if (el) el.textContent = String(n);
    document.getElementById('meus-pares-rotulo').textContent = n === 1 ? 'par' : 'pares';
  }

  function atualizarCartasViradasDisplay(count) {
    var numero = document.getElementById('cartas-viradas-count');
    var dica = document.getElementById('cartas-dica');
    if (numero) numero.textContent = String(Math.min(count, 2));
    if (!dica) return;
    if (travado()) dica.textContent = 'Olhe a foto na TV!';
    else if (count <= 0) dica.textContent = 'Toque em 2 cartas para virar';
    else if (count === 1) dica.textContent = 'Vire mais uma carta!';
    else dica.textContent = 'Conferindo…';
  }

  async function clicarCarta(posicao) {
    if (bloqueioClique || processandoResolucao || travado()) return;
    if (!minhaVez() || !tabuleiroAtual) return;
    var cartaId = tabuleiroAtual.posicoes[posicao];
    var carta = tabuleiroAtual.cartas[cartaId];
    if (!carta || carta.encontrada) return;
    bloqueioClique = true;
    var abriuPar = false;
    try {
      var ref = database.ref('jogada_atual/' + partidaId);
      await ref.once('value');
      var tx = await ref.transaction(function (atual) {
        if (atual == null) return atual;
        if (atual.encerrada) return;
        if (atual.jogadorId !== meuJogadorId) return;
        var viradas = Memoria.comoLista(atual.cartasViradas);
        if (viradas.length >= 2 || viradas.indexOf(posicao) !== -1) return;
        viradas.push(posicao);
        atual.cartasViradas = viradas;
        return atual;
      });
      if (!tx.committed) return;
      var jogada = tx.snapshot.val() || {};
      var viradas = Memoria.comoLista(jogada.cartasViradas);
      jogadaAtual = jogada;
      aplicarViradas();
      atualizarCartasViradasDisplay(viradas.length);
      if (viradas.length === 2 && viradas[viradas.length - 1] === posicao) {
        abriuPar = true;
        await Memoria.esperar(Memoria.prefereMenosMovimento() ? 350 : 750);
        var resultado = await resolverJogada(viradas.slice(0, 2));
        if (resultado === 'acerto') {
          vibrar([100, 50, 100]);
          Festa.confete({ x: .5, y: .6, quantos: 60 });
        } else if (resultado === 'erro') {
          vibrar([180]);
        }
      }
    } catch (error) {
      console.error(error);
      Memoria.mostrarToast(Memoria.mensagemErro(error));
    } finally {
      if (!abriuPar) bloqueioClique = false;
      else setTimeout(function () { bloqueioClique = false; }, 900);
    }
  }

  async function resolverJogada(posicoes) {
    if (processandoResolucao) return null;
    processandoResolucao = true;
    try {
      var jogada = await Memoria.reivindicarJogada(database, partidaId, function (atual) {
        var viradas = Memoria.comoLista(atual.cartasViradas);
        return viradas.length >= 2 && viradas[0] === posicoes[0] && viradas[1] === posicoes[1];
      }, 'resolvida');
      if (!jogada) return null;
      var tabSnap = await database.ref('tabuleiro/' + partidaId).once('value');
      var tab = tabSnap.val();
      if (!tab) return null;
      var c1 = tab.cartas[tab.posicoes[posicoes[0]]];
      var c2 = tab.cartas[tab.posicoes[posicoes[1]]];
      var acertou = Memoria.mesmaFoto(c1, c2);
      await database.ref('ultima_jogada/' + partidaId).set({
        jogador: jogada.jogadorId,
        tipo: acertou ? 'acerto' : 'erro',
        posicoes: posicoes,
        timestamp: Date.now()
      });
      await Memoria.incrementarNumero(database, 'partidas/' + partidaId + '/totalJogadas');
      if (acertou) {
        await database.ref('tabuleiro/' + partidaId + '/cartas/' + c1.id + '/encontrada').set(true);
        await database.ref('tabuleiro/' + partidaId + '/cartas/' + c2.id + '/encontrada').set(true);
        await Memoria.incrementarNumero(database, 'jogadores/' + jogada.jogadorId + '/pares');
        var total = await Memoria.incrementarNumero(database, 'partidas/' + partidaId + '/paresEncontrados');
        var partidaSnap = await database.ref('partidas/' + partidaId).once('value');
        var partida = partidaSnap.val() || {};
        if (total >= (partida.totalPares || 0)) await finalizarPartida();
        else {
          await database.ref('jogada_atual/' + partidaId).set({
            jogadorId: jogada.jogadorId,
            cartasViradas: [],
            inicioJogada: Date.now()
          });
        }
        return 'acerto';
      }
      await Memoria.passarVez(database, partidaId, jogada.jogadorId);
      return 'erro';
    } catch (error) {
      console.error(error);
      return null;
    } finally {
      processandoResolucao = false;
    }
  }

  async function finalizarPartida() {
    var ranking = await Memoria.listarJogadoresAtivos(database, partidaId);
    ranking.sort(function (a, b) { return (b.pares || 0) - (a.pares || 0); });
    var topo = ranking[0];
    var maior = topo ? (topo.pares || 0) : 0;
    var empatados = ranking.filter(function (j) { return (j.pares || 0) === maior; });
    await database.ref('partidas/' + partidaId).update({
      finalizada: true,
      jogando: false,
      vencedor: empatados.length === 1 && topo ? topo.id : null
    });
  }

  async function vigiarTempo() {
    atualizarTextoTimer();
    if (!partidaAtual || !jogadaAtual || !partidaAtual.jogando || partidaAtual.finalizada) return;
    var viradas = Memoria.comoLista(jogadaAtual.cartasViradas);
    if (viradas.length >= 2) {
      var chavePar = String(jogadaAtual.inicioJogada) + ':' + viradas.join(',');
      if (vistoParChave !== chavePar) {
        vistoParChave = chavePar;
        vistoParEm = Date.now();
      }
      if (!processandoResolucao && !bloqueioClique && Date.now() - vistoParEm > 4500) {
        await resolverJogada(viradas.slice(0, 2));
      }
      return;
    }
    vistoParChave = '';
    vistoParEm = 0;
    if (jogadaAtual.encerrada || processandoTempo) return;
    if (Memoria.tempoRestante(jogadaAtual, partidaAtual.tempoPorJogada) > 0) return;
    processandoTempo = true;
    try {
      var inicio = jogadaAtual.inicioJogada;
      var tempo = partidaAtual.tempoPorJogada;
      var reivindicada = await Memoria.reivindicarJogada(database, partidaId, function (atual) {
        if (atual.inicioJogada !== inicio) return false;
        if (Memoria.comoLista(atual.cartasViradas).length >= 2) return false;
        return Memoria.tempoRestante(atual, tempo) <= 0;
      }, 'tempo');
      if (!reivindicada) return;
      await database.ref('ultima_jogada/' + partidaId).set({
        jogador: reivindicada.jogadorId,
        tipo: 'tempo',
        posicoes: Memoria.comoLista(reivindicada.cartasViradas),
        timestamp: Date.now()
      });
      await Memoria.incrementarNumero(database, 'partidas/' + partidaId + '/totalJogadas');
      await Memoria.passarVez(database, partidaId, reivindicada.jogadorId);
    } catch (error) {
      console.error(error);
    } finally {
      processandoTempo = false;
    }
  }

  function reagirUltimaJogada(ultima) {
    if (!ultima || !ultima.timestamp) return;
    var chave = String(ultima.timestamp) + ':' + ultima.tipo;
    if (chave === ultimaChave) return;
    ultimaChave = chave;
    if (Date.now() - ultima.timestamp > 6000) return;
    if (ultima.tipo === 'tempo' && ultima.jogador === meuJogadorId) {
      mostrarFeedback('tempo');
      vibrar([80, 40, 80]);
    } else if (ultima.tipo === 'acerto' && ultima.jogador === meuJogadorId) {
      mostrarFeedback('acerto');
    } else if (ultima.tipo === 'erro' && ultima.jogador === meuJogadorId) {
      mostrarFeedback('erro');
    }
  }

  function mostrarFeedback(tipo) {
    var overlay = document.createElement('div');
    overlay.className = 'feedback-overlay ' + tipo;
    var titulo = tipo === 'acerto' ? 'Acertou!' : (tipo === 'tempo' ? 'Tempo esgotado!' : 'Não foi dessa vez!');
    var texto = tipo === 'acerto' ? '+1 par para você. A vez continua sua!' : 'Vez de outra pessoa.';
    overlay.innerHTML = '<div class="feedback-content"><h2 class="feedback-titulo">' + titulo + '</h2><p class="feedback-texto">' + texto + '</p></div>';
    document.body.appendChild(overlay);
    setTimeout(function () { overlay.remove(); }, 1400);
  }

  function vibrar(pattern) {
    if (navigator.vibrate) navigator.vibrate(pattern);
  }



  var COROA = '<svg viewBox="0 0 120 80" aria-hidden="true"><path d="M8 70 2 18l28 22L60 4l30 36 28-22-6 52z" fill="#ffb42e" stroke="#a86400" stroke-width="4" stroke-linejoin="round"/><path d="M10 62h100" stroke="#a86400" stroke-width="4"/><circle cx="60" cy="50" r="7" fill="#ff5a45"/><circle cx="32" cy="53" r="5" fill="#1546a0"/><circle cx="88" cy="53" r="5" fill="#1546a0"/></svg>';

  async function mostrarFimDeJogo() {
    if (fimMostrado) return;
    fimMostrado = true;
    var ordem = Memoria.classificar(await Memoria.listarJogadoresAtivos(database, partidaId));
    if (!partidaAtual || !partidaAtual.finalizada) return;
    var ganhou = ordem.filter(function (l) { return l.lugar === 1; });
    var eu = ordem.filter(function (l) { return l.jogador.id === meuJogadorId; })[0];
    var venci = !!eu && eu.lugar === 1;
    var nomes = ganhou.map(function (l) { return l.jogador.nome || 'Jogador'; });
    document.getElementById('fim-titulo').textContent = !ganhou.length ? 'Fim de jogo!'
      : ganhou.length === 1 ? (venci ? 'Você venceu!' : nomes[0] + ' venceu!')
        : venci ? 'Você venceu, com empate!' : 'Empate! ' + Memoria.listarNomes(nomes) + ' venceram!';
    var fotos = document.getElementById('fim-foto');
    fotos.replaceChildren();
    fotos.classList.toggle('varias', ganhou.length > 1);
    ganhou.sort(function (a, b) { return (b === eu) - (a === eu); }).slice(0, 3).forEach(function (l) {
      var quadro = document.createElement('div');
      quadro.innerHTML = COROA;
      quadro.appendChild(Memoria.fotoDe(l.jogador, ''));
      fotos.appendChild(quadro);
    });
    document.getElementById('fim-posicao').textContent = eu ? 'Você ficou em ' + eu.lugar + 'º,' : '';
    document.getElementById('fim-pares').textContent = eu ? 'com ' + Memoria.plural(eu.pares) + '.' : '';
    var ranking = document.getElementById('ranking-final');
    ranking.replaceChildren();
    ordem.forEach(function (linha) { ranking.appendChild(linhaDoPlacar(linha, true)); });
    mostrarTela('tela-fim');
    Festa.confete({ quantos: venci ? 160 : 60 });
    if (venci) { Festa.fogos(9000); vibrar([80, 60, 80, 60, 260]); }
    Memoria.anunciar('Fim de jogo.' + (eu ? ' Você ficou em ' + eu.lugar + 'º.' : ''));
  }

  async function sairDaPartida() {
    try {
      if (meuJogadorId) await database.ref('jogadores/' + meuJogadorId + '/ativo').set(false);
    } catch (error) {
      console.error(error);
    }
    localStorage.removeItem('jogador_' + partidaId);
    meuJogadorId = null;
    window.location.reload();
  }



  async function init() {
    var params = new URLSearchParams(window.location.search);
    partidaId = params.get('partida');
    if (!partidaId) {
      mostrarErro('Partida não encontrada', 'Escaneie o QR code na TV ou peça um novo link ao operador.');
      return;
    }
    try {
      var servicos = Memoria.iniciarFirebase();
      database = servicos.database;
      storage = servicos.storage;
    } catch (error) {
      mostrarErro('Sem conexão', 'Não foi possível carregar o Firebase. Verifique a internet e tente de novo.');
      return;
    }
    Memoria.observarConexao(database, document.getElementById('status-conexao'));
    try {
      var snap = await database.ref('partidas/' + partidaId).once('value');
      var partida = snap.val();
      if (!partida) {
        mostrarErro('Partida não encontrada', 'Esse QR code não corresponde a uma partida. Peça outro ao operador.');
        return;
      }
      if (!partida.ativa) {
        mostrarErro('Partida encerrada', 'Peça ao operador para criar uma nova ou abrir a partida de novo.');
        return;
      }
      partidaAtual = partida;
      meuJogadorId = localStorage.getItem('jogador_' + partidaId);
      if (meuJogadorId) {
        var jogadorSnap = await database.ref('jogadores/' + meuJogadorId).once('value');
        var jogador = jogadorSnap.val();
        if (jogador && jogador.ativo && jogador.partidaId === partidaId) {
          iniciarListeners();
          return;
        }
        localStorage.removeItem('jogador_' + partidaId);
        meuJogadorId = null;
      }
      document.getElementById('partida-nome').textContent = partida.nome || 'Jogo da Memória';
      observarVagas();
      mostrarTela('tela-cadastro');
    } catch (error) {
      console.error(error);
      mostrarErro('Não deu para entrar', Memoria.mensagemErro(error));
    }
  }

  document.getElementById('btn-camera').addEventListener('click', function () {
    document.getElementById('input-camera').click();
  });
  document.getElementById('btn-galeria').addEventListener('click', function () {
    document.getElementById('input-galeria').click();
  });
  document.getElementById('input-camera').addEventListener('change', handleFotoUpload);
  document.getElementById('input-galeria').addEventListener('change', handleFotoUpload);
  document.getElementById('input-nome').addEventListener('input', verificarFormulario);
  document.getElementById('input-nome').addEventListener('keydown', function (evento) {
    if (evento.key === 'Enter') entrarNoJogo();
  });
  document.getElementById('btn-entrar').addEventListener('click', entrarNoJogo);
  var btnSair = document.getElementById('btn-sair');
  if (btnSair) btnSair.addEventListener('click', sairDaPartida);

  window.sairDaPartida = sairDaPartida;

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
