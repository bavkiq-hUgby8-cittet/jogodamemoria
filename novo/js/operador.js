(function () {
  'use strict';

  var NIVEIS = {
    facil: { pares: 8, colunas: 4, linhas: 4, nome: 'fácil' },
    medio: { pares: 12, colunas: 6, linhas: 4, nome: 'médio' },
    dificil: { pares: 18, colunas: 6, linhas: 6, nome: 'difícil' }
  };

  var database = null;
  var storage = null;
  var fotosCarregadas = [];
  var enviandoFotos = 0;
  var nivelSelecionado = 'facil';
  var tempoPorJogada = 10;
  var fotosAnteriores = [];
  var fotosSelecionadasModal = [];
  var ouvintesJogadores = new Map();
  var ouvintesJogo = [];
  var relogio = null;
  var partidaAtualId = null;
  var estado = {
    partida: null,
    tabuleiro: null,
    jogada: null,
    jogadores: {},
    fimMostrado: false,
    ultimaChave: null
  };
  var processandoTempo = false;
  var processandoResolucao = false;
  var avisoStorageMostrado = false;
  var vistoParChave = '';
  var vistoParEm = 0;
  var jaListou = false;
  var viradasAntes = 0;
  var fimAgendado = null;
  var FOTO_MS = 5000;
  var foto = null; // a foto grande aberta: { ts, ate, tela, fila }

  function mostrarBanner(texto) {
    var banner = document.getElementById('banner-erro');
    if (!banner) return;
    if (!texto) {
      banner.hidden = true;
      banner.textContent = '';
      return;
    }
    banner.hidden = false;
    banner.textContent = texto;
  }

  function arquivoDeImagem(file) {
    if (!file) return false;
    if (file.type && file.type.indexOf('image/') === 0) return true;
    return /\.(jpe?g|png|webp|gif|bmp|heic|heif)$/i.test(file.name || '');
  }

  function atualizarContador() {
    var count = fotosCarregadas.length;
    var nivel = NIVEIS[nivelSelecionado];
    var botao = document.getElementById('btn-criar');
    var grade = document.getElementById('fotos-grid');
    document.getElementById('fotos-count').textContent = String(count);
    document.getElementById('upload-dica').textContent = enviandoFotos > 0
      ? 'Enviando ' + enviandoFotos + ' foto' + (enviandoFotos > 1 ? 's' : '') + '…'
      : 'Arraste ou clique. Mínimo ' + nivel.pares + ' para o nível ' + nivel.nome;
    botao.disabled = enviandoFotos > 0 || count < nivel.pares;
    botao.textContent = enviandoFotos > 0 ? 'Enviando fotos…' : 'Criar partida';
    // azulejos vazios mostram quantas fotos ainda faltam
    grade.className = 'fotos-grid ' + nivelSelecionado;
    grade.querySelectorAll('.foto-vaga').forEach(function (v) { v.remove(); });
    var faltam = nivel.pares - grade.querySelectorAll('.foto-preview').length;
    for (var i = 0; i < faltam; i++) {
      var vaga = document.createElement('div');
      vaga.className = 'foto-vaga';
      vaga.addEventListener('click', function () { document.getElementById('input-fotos').click(); });
      grade.appendChild(vaga);
    }
  }

  function criarPreview(url, local) {
    var div = document.createElement('div');
    div.className = 'foto-preview';
    div.dataset.url = url;
    var img = document.createElement('img');
    img.src = local || url;
    img.alt = 'Foto carregada para as cartas';
    img.addEventListener('error', function () {
      img.alt = 'Foto indisponível';
      img.classList.add('img-quebrada');
    });
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn-remover';
    btn.setAttribute('aria-label', 'Remover foto');
    btn.textContent = '✕';
    btn.addEventListener('click', function (evento) {
      evento.stopPropagation();
      fotosCarregadas = fotosCarregadas.filter(function (item) { return item !== div.dataset.url; });
      if (img.src.indexOf('blob:') === 0) URL.revokeObjectURL(img.src);
      div.remove();
      atualizarContador();
    });
    div.appendChild(img);
    div.appendChild(btn);
    return div;
  }

  async function handleFiles(files) {
    var lista = Array.prototype.slice.call(files || []);
    var grade = document.getElementById('fotos-grid');
    var ignorados = 0;
    for (var i = 0; i < lista.length; i++) {
      var file = lista[i];
      if (!arquivoDeImagem(file)) {
        ignorados += 1;
        continue;
      }
      enviandoFotos += 1;
      atualizarContador();
      var local = URL.createObjectURL(file);
      var preview = criarPreview('', local);
      grade.insertBefore(preview, grade.querySelector('.foto-vaga'));
      atualizarContador();
      try {
        var guardada = await Memoria.guardarFoto(storage, file, 'memorias', 640, 640);
        await FotoGrande.guardar(guardada.url, file);
        if (guardada.embutida && !avisoStorageMostrado) {
          avisoStorageMostrado = true;
          var aviso = document.getElementById('aviso-storage');
          if (aviso) {
            aviso.hidden = false;
            aviso.textContent = 'O Firebase Storage não entregou as fotos (a cobrança do projeto está desativada). As fotos novas ficam salvas dentro da partida e funcionam na TV e no celular.';
          }
        }
        fotosCarregadas.push(guardada.url);
        preview.dataset.url = guardada.url;
        URL.revokeObjectURL(local);
        preview.querySelector('img').src = guardada.url;
      } catch (error) {
        console.error(error);
        URL.revokeObjectURL(local);
        preview.remove();
        Memoria.mostrarToast(error.message === 'formato'
          ? 'Não consegui abrir uma das fotos. Use JPG, PNG ou WebP.'
          : Memoria.mensagemErro(error));
      } finally {
        enviandoFotos -= 1;
        atualizarContador();
      }
    }
    if (!lista.length) return;
    if (ignorados === lista.length) {
      Memoria.mostrarToast('Não reconheci essas fotos. Use JPG, PNG ou WebP.');
    }
  }

  function prepararUpload() {
    var zona = document.getElementById('upload-zone');
    var input = document.getElementById('input-fotos');
    zona.addEventListener('dragover', function (evento) {
      evento.preventDefault();
      zona.classList.add('dragover');
    });
    zona.addEventListener('dragleave', function () {
      zona.classList.remove('dragover');
    });
    zona.addEventListener('drop', function (evento) {
      evento.preventDefault();
      zona.classList.remove('dragover');
      handleFiles(evento.dataTransfer.files);
    });
    zona.addEventListener('keydown', function (evento) {
      if (evento.key === 'Enter' || evento.key === ' ') {
        evento.preventDefault();
        input.click();
      }
    });
    input.addEventListener('change', function () {
      handleFiles(input.files);
      input.value = '';
    });
  }

  function selecionarNivel(nivel) {
    if (!NIVEIS[nivel]) return;
    nivelSelecionado = nivel;
    document.querySelectorAll('.nivel-btn').forEach(function (btn) {
      var ativo = btn.dataset.nivel === nivel;
      btn.classList.toggle('selecionado', ativo);
      btn.setAttribute('aria-pressed', ativo ? 'true' : 'false');
    });
    atualizarContador();
  }

  function atualizarTempo(valor) {
    tempoPorJogada = parseInt(valor, 10) || 10;
    document.getElementById('tempo-valor').textContent = String(tempoPorJogada);
  }

  function urlDoJogador(partidaId) {
    var url = new URL('jogador.html', window.location.href);
    url.search = '';
    url.hash = '';
    url.searchParams.set('partida', partidaId);
    return url.toString();
  }

  async function desenharQR(elemento, texto) {
    try {
      var img = document.createElement('img');
      img.alt = 'QR code para entrar na partida';
      img.src = await QRCode.toDataURL(texto, { width: 640, margin: 1, errorCorrectionLevel: 'M', color: { dark: '#0a2658', light: '#fffdf6' } });
      elemento.replaceChildren(img);
    } catch (error) {
      console.error(error);
      elemento.textContent = 'QR indisponível. Use o link abaixo.';
    }
  }

  async function copiarTexto(texto) {
    try {
      await navigator.clipboard.writeText(texto);
      Memoria.mostrarToast('Link copiado.');
    } catch (error) {
      Memoria.mostrarToast('Selecione o link e copie manualmente.');
    }
  }

  function observarJogadores(partidaId) {
    if (ouvintesJogadores.has(partidaId)) return;
    var ref = database.ref('jogadores');
    var tratar = function (snap) {
      var lista = document.getElementById('jogadores-lista-' + partidaId);
      var count = document.getElementById('jogadores-count-' + partidaId);
      if (!lista || !count) return;
      var jogadores = Memoria.jogadoresDaPartida(snap, partidaId);
      count.textContent = jogadores.length + ' de 6 jogadores';
      var ids = {};
      jogadores.forEach(function (jogador) {
        ids[jogador.id] = true;
        if (lista.querySelector('[data-id="' + jogador.id + '"]')) return;
        var badge = document.createElement('div');
        badge.className = 'jogador-badge';
        badge.dataset.id = jogador.id;
        var nome = document.createElement('span');
        nome.textContent = jogador.nome || 'Jogador';
        badge.appendChild(Memoria.fotoDe(jogador, ''));
        badge.appendChild(nome);
        lista.appendChild(badge);
      });
      lista.querySelectorAll('[data-id]').forEach(function (el) { if (!ids[el.dataset.id]) el.remove(); });
      var espera = lista.querySelector('.espera');
      if (jogadores.length && espera) espera.remove();
      else if (!jogadores.length && !espera) {
        espera = document.createElement('p');
        espera.className = 'espera';
        espera.textContent = 'Quem entrar aparece aqui.';
        lista.appendChild(espera);
      }
    };
    ref.on('value', tratar);
    ouvintesJogadores.set(partidaId, function () { ref.off('value', tratar); });
  }

  function criarCardPartida(id, partida) {
    var card = document.createElement('article');
    card.className = 'partida-card';
    card.dataset.partida = id;
    var link = urlDoJogador(id);
    card.innerHTML =
      '<div class="qr"><div class="qr-code"></div><p>Aponte a câmera e entre</p></div>' +
      '<div><h3 class="partida-nome"></h3><p class="partida-info"><span class="info-nivel"></span><span class="info-tempo"></span><span class="info-gente">0 de 6 jogadores</span></p></div>' +
      '<div class="jogadores-lista"></div>' +
      '<div class="partida-btns"><button type="button" class="btn-ouro btn-iniciar">Iniciar</button><button type="button" class="liso btn-ver">Ver</button><button type="button" class="liso btn-encerrar">Encerrar</button></div>' +
      '<div class="link-linha"><input class="link-partida" readonly aria-label="Link da partida para o celular"><button type="button" class="btn-copiar">Copiar link</button></div>';
    card.querySelector('.info-gente').id = 'jogadores-count-' + id;
    card.querySelector('.jogadores-lista').id = 'jogadores-lista-' + id;
    card.querySelector('.link-partida').value = link;
    card.querySelector('.btn-copiar').addEventListener('click', function () { copiarTexto(link); });
    card.querySelector('.btn-iniciar').addEventListener('click', function () { iniciarJogo(id); });
    card.querySelector('.btn-ver').addEventListener('click', function () { abrirJogo(id); });
    card.querySelector('.btn-encerrar').addEventListener('click', function () { encerrarPartida(id); });
    atualizarCard(card, partida);
    desenharQR(card.querySelector('.qr-code'), link);
    return card;
  }

  function atualizarCard(card, partida) {
    card.querySelector('.partida-nome').textContent = partida.nome || 'Partida';
    card.querySelector('.info-nivel').textContent = Memoria.nomeNivel(partida.nivel) + ', ' + (partida.totalPares || 0) + ' pares';
    card.querySelector('.info-tempo').textContent = (partida.tempoPorJogada || 10) + ' s por jogada';
    var iniciar = card.querySelector('.btn-iniciar');
    var emJogo = !!partida.jogando && !partida.finalizada;
    iniciar.disabled = emJogo;
    iniciar.textContent = emJogo ? 'Em andamento' : 'Iniciar';
  }

  function mensagemVazia() {
    var vazio = document.createElement('div');
    vazio.className = 'empty-message';
    vazio.innerHTML = '<div class="loader"></div><strong>Nenhuma partida ativa</strong><p>Escolha as fotos e crie uma. O QR code para os celulares aparece aqui.</p>';
    return vazio;
  }

  function carregarPartidas() {
    var ref = database.ref('partidas');
    ref.on('value', function (snapshot) {
      var container = document.getElementById('partidas-lista');
      var brutas = snapshot.val() || {};
      var ativas = Object.keys(brutas)
        .filter(function (id) { return brutas[id] && brutas[id].ativa; })
        .map(function (id) { return [id, brutas[id]]; })
        .sort(function (a, b) { return (b[1].criadaEm || 0) - (a[1].criadaEm || 0); });

      if (!ativas.length) {
        ouvintesJogadores.forEach(function (parar) { parar(); });
        ouvintesJogadores.clear();
        container.replaceChildren(mensagemVazia());
        return;
      }

      var grade = container.querySelector('.partidas-grid');
      if (!grade) {
        container.replaceChildren();
        grade = document.createElement('div');
        grade.className = 'partidas-grid';
        container.appendChild(grade);
      }

      var ids = {};
      ativas.forEach(function (par) { ids[par[0]] = true; });
      Array.prototype.slice.call(grade.querySelectorAll('[data-partida]')).forEach(function (card) {
        if (!ids[card.dataset.partida]) {
          var parar = ouvintesJogadores.get(card.dataset.partida);
          if (parar) parar();
          ouvintesJogadores.delete(card.dataset.partida);
          card.remove();
        }
      });

      ativas.forEach(function (par) {
        var existente = grade.querySelector('[data-partida="' + par[0] + '"]');
        if (!existente) {
          var card = criarCardPartida(par[0], par[1]);
          if (jaListou) grade.prepend(card);
          else grade.appendChild(card);
          observarJogadores(par[0]);
        } else atualizarCard(existente, par[1]);
      });
      jaListou = true;
    }, function (error) {
      console.error(error);
      mostrarBanner(Memoria.mensagemErro(error));
    });
  }

  async function criarPartida() {
    var botao = document.getElementById('btn-criar');
    var minimo = NIVEIS[nivelSelecionado].pares;
    if (enviandoFotos > 0) {
      Memoria.mostrarToast('Espere as fotos terminarem de carregar.');
      return;
    }
    if (fotosCarregadas.length < minimo) {
      Memoria.mostrarToast('Você precisa de pelo menos ' + minimo + ' fotos para o nível ' + Memoria.nomeNivel(nivelSelecionado) + '.');
      return;
    }
    var nomeCampo = document.getElementById('nome-partida').value.trim();
    var nome = nomeCampo || 'Jogo da Memória';
    botao.disabled = true;
    botao.textContent = 'Criando…';
    try {
      var escolhidas = Memoria.embaralhar(fotosCarregadas).slice(0, minimo);
      var tabuleiro = Memoria.criarTabuleiro(escolhidas);
      var partidaId = database.ref('partidas').push().key;
      await database.ref('partidas/' + partidaId).set({
        nome: nome,
        fotos: escolhidas,
        nivel: nivelSelecionado,
        totalPares: minimo,
        tempoPorJogada: tempoPorJogada,
        maxJogadores: 6,
        ativa: true,
        jogando: false,
        vezDoJogador: null,
        paresEncontrados: 0,
        totalJogadas: 0,
        finalizada: false,
        vencedor: null,
        criadaEm: Date.now()
      });
      await database.ref('tabuleiro/' + partidaId).set(tabuleiro);
      fotosCarregadas = [];
      document.getElementById('fotos-grid').replaceChildren();
      document.getElementById('nome-partida').value = '';
      atualizarContador();
      Memoria.mostrarToast('Partida criada. Mostre o QR code para a família.');
      Memoria.anunciar('Partida ' + nome + ' criada.');
    } catch (error) {
      console.error(error);
      Memoria.mostrarToast(Memoria.mensagemErro(error));
      atualizarContador();
    }
  }

  async function abrirFotosAnteriores() {
    var modal = document.getElementById('modal-fotos');
    modal.classList.add('ativa');
    fotosSelecionadasModal = [];
    atualizarContadorModal();
    var corpo = document.getElementById('modal-fotos-body');
    corpo.innerHTML = '<div class="modal-loading"><div class="loader"></div><p>Carregando fotos...</p></div>';
    try {
      fotosAnteriores = await coletarFotosAnteriores();
      if (!fotosAnteriores.length) {
        corpo.innerHTML = '<div class="modal-empty"><p>Nenhuma foto encontrada nas partidas anteriores.</p></div>';
        return;
      }
      renderizarFotosAnteriores();
    } catch (error) {
      console.error(error);
      corpo.innerHTML = '<div class="modal-empty"><p>' + Memoria.escaparHtml(Memoria.mensagemErro(error)) + '</p></div>';
    }
  }

  async function coletarFotosAnteriores() {
    var vistas = {};
    var fotos = [];
    function adicionar(url) {
      if (!url || vistas[url]) return;
      vistas[url] = true;
      fotos.push(url);
    }
    var snap = await database.ref('partidas').once('value');
    snap.forEach(function (child) {
      var dados = child.val() || {};
      (dados.fotos || []).forEach(adicionar);
    });
    return fotos;
  }

  function renderizarFotosAnteriores() {
    var corpo = document.getElementById('modal-fotos-body');
    corpo.replaceChildren();
    var aviso = document.createElement('p');
    aviso.className = 'aviso-storage';
    aviso.textContent = 'Fotos antigas guardadas só no Storage podem não abrir enquanto a cobrança do Firebase estiver desativada. As que abrirem podem ser reutilizadas.';
    corpo.appendChild(aviso);
    var grade = document.createElement('div');
    grade.className = 'fotos-anteriores-grid';
    fotosAnteriores.forEach(function (url, idx) {
      var item = document.createElement('button');
      item.type = 'button';
      item.className = 'foto-anterior';
      item.dataset.idx = String(idx);
      item.setAttribute('aria-pressed', 'false');
      item.setAttribute('aria-label', 'Foto ' + (idx + 1));
      var img = document.createElement('img');
      img.alt = '';
      img.loading = 'lazy';
      img.src = url;
      img.addEventListener('error', function () {
        item.classList.add('indisponivel');
        item.disabled = true;
        item.setAttribute('aria-label', 'Foto indisponível');
      });
      var check = document.createElement('div');
      check.className = 'check';
      check.textContent = '✓';
      item.appendChild(img);
      item.appendChild(check);
      item.addEventListener('click', function () { toggleFotoAnterior(idx); });
      grade.appendChild(item);
    });
    corpo.appendChild(grade);
  }

  function toggleFotoAnterior(idx) {
    var url = fotosAnteriores[idx];
    var botoes = document.querySelectorAll('.foto-anterior');
    var botao = botoes[idx];
    if (!botao || botao.classList.contains('indisponivel')) return;
    var pos = fotosSelecionadasModal.indexOf(url);
    if (pos === -1) fotosSelecionadasModal.push(url);
    else fotosSelecionadasModal.splice(pos, 1);
    var selecionada = pos === -1;
    botao.classList.toggle('selecionada', selecionada);
    botao.setAttribute('aria-pressed', selecionada ? 'true' : 'false');
    atualizarContadorModal();
  }

  function atualizarContadorModal() {
    var count = fotosSelecionadasModal.length;
    document.getElementById('fotos-selecionadas-count').textContent = String(count);
    document.getElementById('btn-usar-fotos').disabled = count === 0;
  }

  function fecharFotosAnteriores() {
    document.getElementById('modal-fotos').classList.remove('ativa');
  }

  function usarFotosSelecionadas() {
    var grade = document.getElementById('fotos-grid');
    fotosSelecionadasModal.forEach(function (url) {
      if (fotosCarregadas.indexOf(url) !== -1) return;
      fotosCarregadas.push(url);
      grade.insertBefore(criarPreview(url), grade.querySelector('.foto-vaga'));
    });
    atualizarContador();
    fecharFotosAnteriores();
  }

  async function iniciarJogo(partidaId) {
    try {
      var partidaSnap = await database.ref('partidas/' + partidaId).once('value');
      var partida = partidaSnap.val();
      if (partida && (partida.finalizada || (partida.paresEncontrados || 0) > 0)) {
        partidaAtualId = partidaId;
        await reiniciarMesa(partida);
        abrirJogo(partidaId);
        return;
      }
      var jogadores = await Memoria.listarJogadoresAtivos(database, partidaId);
      if (!jogadores.length) {
        Memoria.mostrarToast('Espere pelo menos 1 jogador entrar na partida.');
        return;
      }
      for (var i = 0; i < jogadores.length; i++) {
        await database.ref('jogadores/' + jogadores[i].id + '/ordem').set(i);
      }
      var primeiro = jogadores[0].id;
      await database.ref('partidas/' + partidaId).update({
        jogando: true,
        finalizada: false,
        vezDoJogador: primeiro,
        paresEncontrados: 0,
        totalJogadas: 0,
        vencedor: null
      });
      await database.ref('jogada_atual/' + partidaId).set({
        jogadorId: primeiro,
        cartasViradas: [],
        inicioJogada: Date.now()
      });
      abrirJogo(partidaId);
    } catch (error) {
      console.error(error);
      Memoria.mostrarToast(Memoria.mensagemErro(error));
    }
  }

  async function reiniciarMesa(partida) {
    var id = partidaAtualId;
    var tabuleiro = Memoria.criarTabuleiro(partida.fotos || []);
    var jogadores = await Memoria.listarJogadoresAtivos(database, id);
    await Promise.all(jogadores.map(function (jogador, idx) {
      return database.ref('jogadores/' + jogador.id).update({ pares: 0, ordem: idx });
    }));
    var primeiro = jogadores[0] ? jogadores[0].id : null;
    await database.ref('partidas/' + id).update({
      jogando: !!primeiro,
      vezDoJogador: primeiro,
      paresEncontrados: 0,
      totalJogadas: 0,
      finalizada: false,
      vencedor: null,
      ativa: true
    });
    await database.ref('tabuleiro/' + id).set(tabuleiro);
    await database.ref('ultima_jogada/' + id).remove();
    if (primeiro) {
      await database.ref('jogada_atual/' + id).set({
        jogadorId: primeiro,
        cartasViradas: [],
        inicioJogada: Date.now()
      });
    }
  }

  function limparJogo() {
    ouvintesJogo.forEach(function (parar) { parar(); });
    ouvintesJogo = [];
    if (relogio) clearInterval(relogio);
    relogio = null;
    clearTimeout(fimAgendado);
    Festa.parar();
    if (foto) { foto.tela.destruir(); foto = null; }
    viradasAntes = 0;
    estado = {
      partida: null,
      tabuleiro: null,
      jogada: null,
      jogadores: {},
      fimMostrado: false,
      ultimaChave: null
    };
    var tabuleiro = document.getElementById('tabuleiro');
    if (tabuleiro) {
      tabuleiro.replaceChildren();
      delete tabuleiro.dataset.assinatura;
    }
  }

  function abrirJogo(partidaId) {
    limparJogo();
    partidaAtualId = partidaId;
    mostrarTela('tela-jogo');
    carregarJogo(partidaId);
  }

  function carregarJogo(partidaId) {
    var partidaRef = database.ref('partidas/' + partidaId);
    var aoPartida = function (snap) {
      var partida = snap.val();
      if (!partida) return;
      estado.partida = partida;
      document.getElementById('jogo-titulo').textContent = partida.nome || 'Jogo da Memória';
      document.getElementById('stat-total').textContent = String(partida.totalPares || 0);
      document.getElementById('stat-encontrados').textContent = String(partida.paresEncontrados || 0);
      document.getElementById('stat-faltam').textContent = String((partida.totalPares || 0) - (partida.paresEncontrados || 0));
      document.getElementById('stat-jogadas').textContent = String(partida.totalJogadas || 0);
      if (partida.finalizada) {
        if (!estado.fimMostrado) {
          estado.fimMostrado = true;
          // a foto do último par aparece inteira antes da festa
          fimAgendado = setTimeout(function () {
            depoisDaFoto(function () { fimAgendado = setTimeout(function () { mostrarFimDeJogo(partidaId); }, 900); });
          }, estado.tabuleiro ? 1400 : 0);
          pararTempo();
        }
      } else {
        estado.fimMostrado = false;
      }
      atualizarVezAtual(partida.vezDoJogador);
      destacarRanking(partida.vezDoJogador);
      if (estado.tabuleiro) renderizarTabuleiro();
    };
    partidaRef.on('value', aoPartida);
    ouvintesJogo.push(function () { partidaRef.off('value', aoPartida); });

    var tabRef = database.ref('tabuleiro/' + partidaId);
    var aoTab = function (snap) {
      estado.tabuleiro = snap.val();
      if (estado.tabuleiro && estado.partida) renderizarTabuleiro();
    };
    tabRef.on('value', aoTab);
    ouvintesJogo.push(function () { tabRef.off('value', aoTab); });

    var jogadaRef = database.ref('jogada_atual/' + partidaId);
    var aoJogada = function (snap) {
      estado.jogada = snap.val();
      aplicarViradas();
      pararTempo();
      vigiarTempo();
    };
    jogadaRef.on('value', aoJogada);
    ouvintesJogo.push(function () { jogadaRef.off('value', aoJogada); });

    var jogadoresRef = database.ref('jogadores');
    var aoJogadores = function (snap) {
      var mapa = {};
      snap.forEach(function (child) {
        var jogador = child.val();
        if (jogador && jogador.partidaId === partidaId && jogador.ativo) {
          mapa[child.key] = Object.assign({ id: child.key }, jogador);
        }
      });
      estado.jogadores = mapa;
      atualizarRanking();
      if (estado.partida) atualizarVezAtual(estado.partida.vezDoJogador);
    };
    jogadoresRef.on('value', aoJogadores);
    ouvintesJogo.push(function () { jogadoresRef.off('value', aoJogadores); });

    var ultimaRef = database.ref('ultima_jogada/' + partidaId);
    var aoUltima = function (snap) { mostrarUltimaJogada(snap.val()); };
    ultimaRef.on('value', aoUltima);
    ouvintesJogo.push(function () { ultimaRef.off('value', aoUltima); });

    relogio = setInterval(vigiarTempo, 400);
  }

  function assinaturaTabuleiro() {
    var tab = estado.tabuleiro;
    if (!tab || !tab.posicoes || !estado.partida) return '';
    return estado.partida.nivel + '|' + tab.posicoes.join(',');
  }

  function renderizarTabuleiro() {
    var container = document.getElementById('tabuleiro');
    var tab = estado.tabuleiro;
    if (!container || !tab || !tab.posicoes) return;
    var assinatura = assinaturaTabuleiro();
    if (container.dataset.assinatura !== assinatura) {
      container.dataset.assinatura = assinatura;
      container.className = 'tabuleiro ' + (estado.partida.nivel || 'facil');
      container.replaceChildren();
      var colunas = (NIVEIS[estado.partida.nivel] || NIVEIS.facil).colunas;
      tab.posicoes.forEach(function (cartaId, idx) {
        var carta = tab.cartas[cartaId] || {};
        var div = document.createElement('div');
        div.className = 'carta chegando';
        setTimeout(function () { div.classList.remove('chegando'); }, 800 + idx * 28);
        div.dataset.posicao = String(idx);
        div.dataset.carta = cartaId;
        div.style.setProperty('--i', idx);
        div.style.setProperty('--d', idx % colunas + Math.floor(idx / colunas));
        div.innerHTML = '<div class="carta-inner"><div class="carta-verso"></div><div class="carta-frente"></div></div>';
        var frente = div.querySelector('.carta-frente');
        var img = document.createElement('img');
        img.alt = 'Foto da carta';
        img.src = Memoria.urlDaCarta(carta, estado.partida.fotos);
        img.addEventListener('error', function () {
          frente.classList.add('sem-foto');
          frente.textContent = 'Foto indisponível';
        });
        frente.appendChild(img);
        container.appendChild(div);
      });
    }
    container.querySelectorAll('.carta').forEach(function (div) {
      var carta = tab.cartas[div.dataset.carta];
      div.classList.toggle('encontrada', !!(carta && carta.encontrada));
    });
    aplicarViradas();
  }

  function aplicarViradas() {
    var posicoes = Memoria.comoLista(estado.jogada && estado.jogada.cartasViradas);
    var set = {};
    posicoes.forEach(function (pos) { set[pos] = true; });
    if (posicoes.length > viradasAntes) Sons.virar();
    viradasAntes = posicoes.length;
    document.querySelectorAll('#tabuleiro .carta').forEach(function (carta) {
      var idx = carta.dataset.posicao;
      carta.classList.toggle('virada', carta.classList.contains('encontrada') || !!set[idx] || carta.classList.contains('segura'));
    });
  }

  function atualizarVezAtual(jogadorId) {
    var container = document.getElementById('vez-container');
    if (!container) return;
    if (!jogadorId || !estado.partida || !estado.partida.jogando) {
      if (container.dataset.jogador !== 'aguardando') {
        container.dataset.jogador = 'aguardando';
        container.innerHTML = '<div class="aguardando"><div class="loader"></div><div></div></div>';
      }
      container.querySelector('.aguardando div:last-child').textContent = estado.partida && estado.partida.finalizada ? 'Fim de jogo!' : 'Aguardando início…';
      return;
    }
    var jogador = estado.jogadores[jogadorId];
    if (!jogador) return;
    if (container.dataset.jogador === jogadorId && document.getElementById('vez-timer')) {
      atualizarTextoTimer();
      return;
    }
    container.dataset.jogador = jogadorId;
    var box = document.createElement('div');
    box.className = 'vez-jogador';
    box.appendChild(Memoria.fotoDe(jogador, 'vez-foto'));
    var meio = document.createElement('div');
    meio.innerHTML = '<div class="vez-rotulo">Vez de</div><div class="vez-nome"></div>';
    meio.querySelector('.vez-nome').textContent = jogador.nome || 'Jogador';
    box.appendChild(meio);
    var relogioEl = document.createElement('div');
    relogioEl.className = 'relogio';
    relogioEl.innerHTML = '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="43"/><circle class="anda" cx="50" cy="50" r="43" pathLength="100"/></svg><span class="vez-timer" id="vez-timer">--</span>';
    box.appendChild(relogioEl);
    container.replaceChildren(box);
    Memoria.anunciar('Vez de ' + (jogador.nome || 'Jogador'));
    atualizarTextoTimer();
  }

  function atualizarTextoTimer() {
    var timer = document.getElementById('vez-timer');
    if (!timer || !estado.partida || !estado.jogada) return;
    var total = estado.partida.tempoPorJogada || 10;
    var restante = Math.min(total, Memoria.tempoRestante(estado.jogada, total));
    timer.textContent = String(restante);
    timer.parentNode.classList.toggle('baixo', restante <= 3);
    timer.parentNode.querySelector('.anda').style.strokeDashoffset = String(100 - 100 * restante / total);
  }

  // As linhas são sempre as mesmas: quem passa à frente sobe deslizando, e quem marca par é comemorado
  function atualizarRanking() {
    var container = document.getElementById('ranking-lista');
    if (!container) return;
    var ordem = Memoria.classificar(Object.keys(estado.jogadores).map(function (id) { return estado.jogadores[id]; }));
    var antes = {};
    container.querySelectorAll('.ranking-item').forEach(function (el) {
      if (!estado.jogadores[el.dataset.id]) el.remove();
      else antes[el.dataset.id] = el.offsetTop;
    });
    ordem.forEach(function (linha) {
      var jogador = linha.jogador;
      var item = container.querySelector('[data-id="' + jogador.id + '"]');
      if (!item) {
        item = document.createElement('div');
        item.className = 'ranking-item';
        item.dataset.id = jogador.id;
        item.innerHTML = '<div class="ranking-posicao"></div><div class="ranking-info"><div class="ranking-nome"></div><div class="ranking-fichas"></div></div><div class="ranking-pares"></div>';
        item.insertBefore(Memoria.fotoDe(jogador, 'ranking-foto'), item.children[1]);
        item.querySelector('.ranking-nome').textContent = jogador.nome || 'Jogador';
        item.dataset.pares = String(linha.pares);
      }
      container.appendChild(item);
      item.querySelector('.ranking-posicao').textContent = linha.lugar + 'º';
      item.querySelector('.ranking-pares').textContent = String(linha.pares);
      item.querySelector('.ranking-fichas').innerHTML = '<i></i>'.repeat(linha.pares);
      item.classList.toggle('lider', linha.lugar === 1 && linha.pares > 0);
      if (linha.pares > Number(item.dataset.pares)) depoisDaFoto(function () { comemorarNoPlacar(item); });
      item.dataset.pares = String(linha.pares);
    });
    if (!Memoria.prefereMenosMovimento()) {
      container.querySelectorAll('.ranking-item').forEach(function (el) {
        var dif = antes[el.dataset.id] == null ? 0 : antes[el.dataset.id] - el.offsetTop;
        if (dif) el.animate([{ transform: 'translateY(' + dif + 'px)' }, { transform: 'none' }], { duration: 650, easing: 'cubic-bezier(.3, 1.2, .5, 1)' });
      });
    }
    if (estado.partida) destacarRanking(estado.partida.vezDoJogador);
  }

  function comemorarNoPlacar(item) {
    item.classList.remove('marcou');
    void item.offsetWidth;
    item.classList.add('marcou');
    var mais = document.createElement('span');
    mais.className = 'mais-um';
    mais.textContent = '+1';
    item.appendChild(mais);
    setTimeout(function () { mais.remove(); item.classList.remove('marcou'); }, 1600);
  }

  /* ---------- a foto do par, bem grande ---------- */
  function depoisDaFoto(fn) { if (foto) foto.fila.push(fn); else fn(); }

  function abrirFoto(posicoes, jogadorId, ts) {
    var img = document.querySelector('#tabuleiro .carta[data-posicao="' + posicoes[0] + '"] img');
    if (!img || !img.naturalWidth) return false;
    if (foto) foto.tela.destruir();
    var fila = foto ? foto.fila : [];
    var esta = foto = { ts: ts, ate: Date.now() + FOTO_MS, fila: fila, parando: false };
    esta.tela = FotoGrande.abrir({
      src: img.src,
      de: img,
      jogador: estado.jogadores[jogadorId] || {},
      ms: FOTO_MS,
      para: function () { return document.querySelector('#ranking-lista [data-id="' + jogadorId + '"] .ranking-foto'); },
      aoFechar: function (pulou) {
        if (foto !== esta) return;
        foto = null;
        if (pulou) soltarTempo(esta.ts);
        setTimeout(function () {
          Festa.confete({ x: .84, y: .4, quantos: 40 });
          esta.fila.forEach(function (fn) { fn(); });
        }, Memoria.prefereMenosMovimento() ? 0 : 480);
      }
    });
    pararTempo();
    return true;
  }

  // O tempo da próxima jogada só começa a correr quando a foto fecha. Quem empurra o início é a TV:
  // assim vale também para um celular aberto na versão antiga, que só conhece "inicioJogada".
  async function pararTempo() {
    var esta = foto;
    if (!esta || esta.parando || !partidaAtualId) return;
    function serve(j) {
      if (!j || j.foto === esta.ts) return false;
      if (j.encerrada) return j.encerrada === 'resolvida' && !!(estado.partida && estado.partida.finalizada);
      return !Memoria.comoLista(j.cartasViradas).length;
    }
    var jogada = estado.jogada;
    // alguém já virou outra carta: a foto sai da frente
    if (jogada && !jogada.encerrada && Memoria.comoLista(jogada.cartasViradas).length === 1) { esta.tela.fechar(false); return; }
    if (!serve(jogada)) return;
    esta.parando = true;
    try {
      await database.ref('jogada_atual/' + partidaAtualId).transaction(function (atual) {
        if (atual == null) return atual;
        if (!serve(atual) || foto !== esta) return;
        var falta = Math.max(0, esta.ate - Date.now());
        atual.foto = esta.ts;
        atual.fotoMs = falta;
        if (!atual.encerrada) atual.inicioJogada = Date.now() + falta;
        return atual;
      });
    } catch (error) {
      console.error(error);
    } finally {
      esta.parando = false;
    }
  }

  async function soltarTempo(ts) {
    if (!partidaAtualId) return;
    try {
      await database.ref('jogada_atual/' + partidaAtualId).transaction(function (atual) {
        if (atual == null) return atual;
        if (atual.foto !== ts || !atual.fotoMs) return;
        atual.fotoMs = 0;
        if (!atual.encerrada && !Memoria.comoLista(atual.cartasViradas).length) atual.inicioJogada = Math.min(atual.inicioJogada, Date.now());
        return atual;
      });
    } catch (error) {
      console.error(error);
    }
  }

  function destacarRanking(jogadorId) {
    document.querySelectorAll('#ranking-lista .ranking-item').forEach(function (item) {
      item.classList.toggle('atual', item.dataset.id === jogadorId);
    });
  }

  function mostrarUltimaJogada(ultima) {
    var container = document.getElementById('ultima-jogada');
    if (!container) return;
    if (!ultima) {
      estado.ultimaChave = '';
      container.className = 'ultima-jogada';
      container.textContent = '';
      return;
    }
    var chave = String(ultima.timestamp || '') + ':' + (ultima.tipo || '');
    var primeira = estado.ultimaChave === null;
    var nova = chave !== estado.ultimaChave;
    estado.ultimaChave = chave;
    var jogador = estado.jogadores[ultima.jogador];
    var nome = jogador ? jogador.nome : 'Jogador';
    container.className = 'ultima-jogada ' + (ultima.tipo || '');
    if (ultima.tipo === 'acerto') container.textContent = nome + ' achou um par!';
    else if (ultima.tipo === 'tempo') container.textContent = nome + ' ficou sem tempo';
    else container.textContent = nome + ' errou';

    // ao abrir a tela, a última jogada é história; daí em diante, toda jogada nova conta
    if (!nova || primeira) return;
    void container.offsetWidth;
    container.classList.add('nova');
    var posicoes = Memoria.comoLista(ultima.posicoes);
    var acerto = ultima.tipo === 'acerto';
    if (acerto) Sons.acerto();
    else if (ultima.tipo === 'tempo') Sons.tempo();
    else Sons.erro();
    posicoes.forEach(function (pos) {
      var carta = document.querySelector('#tabuleiro .carta[data-posicao="' + pos + '"]');
      if (!carta) return;
      // a carta errada fica aberta mais um instante, para quem está vendo de longe
      carta.classList.add('segura', acerto ? 'acertou' : 'errou');
      setTimeout(function () { carta.classList.remove('acertou', 'errou', 'segura'); aplicarViradas(); }, acerto ? 1000 : 900);
    });
    if (acerto && !abrirFoto(posicoes, ultima.jogador, ultima.timestamp)) Festa.confete({ x: .36, y: .55, quantos: 60 });
  }

  async function vigiarTempo() {
    atualizarTextoTimer();
    var partida = estado.partida;
    var jogada = estado.jogada;
    if (!partida || !jogada || !partida.jogando || partida.finalizada || !partidaAtualId) return;
    var viradas = Memoria.comoLista(jogada.cartasViradas);
    if (viradas.length >= 2) {
      var chavePar = String(jogada.inicioJogada) + ':' + viradas.join(',');
      if (vistoParChave !== chavePar) {
        vistoParChave = chavePar;
        vistoParEm = Date.now();
      }
      if (!processandoResolucao && Date.now() - vistoParEm > 4500) {
        await resolverJogada(viradas.slice(0, 2));
      }
      return;
    }
    vistoParChave = '';
    vistoParEm = 0;
    if (jogada.encerrada) return;
    if (Memoria.tempoRestante(jogada, partida.tempoPorJogada) > 0) return;
    if (processandoTempo) return;
    processandoTempo = true;
    try {
      var inicio = jogada.inicioJogada;
      var reivindicada = await Memoria.reivindicarJogada(database, partidaAtualId, function (atual) {
        if (atual.inicioJogada !== inicio) return false;
        if (Memoria.comoLista(atual.cartasViradas).length >= 2) return false;
        return Memoria.tempoRestante(atual, partida.tempoPorJogada) <= 0;
      }, 'tempo');
      if (!reivindicada) return;
      await database.ref('ultima_jogada/' + partidaAtualId).set({
        jogador: reivindicada.jogadorId,
        tipo: 'tempo',
        posicoes: Memoria.comoLista(reivindicada.cartasViradas),
        timestamp: Date.now()
      });
      await Memoria.incrementarNumero(database, 'partidas/' + partidaAtualId + '/totalJogadas');
      await Memoria.passarVez(database, partidaAtualId, reivindicada.jogadorId);
    } catch (error) {
      console.error(error);
    } finally {
      processandoTempo = false;
    }
  }

  async function resolverJogada(posicoes) {
    if (processandoResolucao || !partidaAtualId) return null;
    processandoResolucao = true;
    try {
      var jogada = await Memoria.reivindicarJogada(database, partidaAtualId, function (atual) {
        var viradas = Memoria.comoLista(atual.cartasViradas);
        return viradas.length >= 2 && viradas[0] === posicoes[0] && viradas[1] === posicoes[1];
      }, 'resolvida');
      if (!jogada) return null;
      var tabSnap = await database.ref('tabuleiro/' + partidaAtualId).once('value');
      var tab = tabSnap.val();
      if (!tab) return null;
      var c1 = tab.cartas[tab.posicoes[posicoes[0]]];
      var c2 = tab.cartas[tab.posicoes[posicoes[1]]];
      var acertou = Memoria.mesmaFoto(c1, c2);
      await database.ref('ultima_jogada/' + partidaAtualId).set({
        jogador: jogada.jogadorId,
        tipo: acertou ? 'acerto' : 'erro',
        posicoes: posicoes,
        timestamp: Date.now()
      });
      await Memoria.incrementarNumero(database, 'partidas/' + partidaAtualId + '/totalJogadas');
      if (acertou) {
        await database.ref('tabuleiro/' + partidaAtualId + '/cartas/' + c1.id + '/encontrada').set(true);
        await database.ref('tabuleiro/' + partidaAtualId + '/cartas/' + c2.id + '/encontrada').set(true);
        await Memoria.incrementarNumero(database, 'jogadores/' + jogada.jogadorId + '/pares');
        var total = await Memoria.incrementarNumero(database, 'partidas/' + partidaAtualId + '/paresEncontrados');
        var partidaSnap = await database.ref('partidas/' + partidaAtualId).once('value');
        var partida = partidaSnap.val() || {};
        if (total >= (partida.totalPares || 0)) {
          await finalizarPartida(jogada.jogadorId);
        } else {
          await database.ref('jogada_atual/' + partidaAtualId).set({
            jogadorId: jogada.jogadorId,
            cartasViradas: [],
            inicioJogada: Date.now()
          });
        }
        return 'acerto';
      }
      await Memoria.passarVez(database, partidaAtualId, jogada.jogadorId);
      return 'erro';
    } catch (error) {
      console.error(error);
      return null;
    } finally {
      processandoResolucao = false;
    }
  }

  async function finalizarPartida() {
    var ranking = await Memoria.listarJogadoresAtivos(database, partidaAtualId);
    ranking.sort(function (a, b) { return (b.pares || 0) - (a.pares || 0); });
    var topo = ranking[0];
    var maior = topo ? (topo.pares || 0) : 0;
    var empatados = ranking.filter(function (j) { return (j.pares || 0) === maior; });
    await database.ref('partidas/' + partidaAtualId).update({
      finalizada: true,
      jogando: false,
      vencedor: empatados.length === 1 && topo ? topo.id : null
    });
  }

  var COROA = '<svg viewBox="0 0 120 80" aria-hidden="true"><path d="M8 70 2 18l28 22L60 4l30 36 28-22-6 52z" fill="#ffb42e" stroke="#a86400" stroke-width="4" stroke-linejoin="round"/><path d="M10 62h100" stroke="#a86400" stroke-width="4"/><circle cx="60" cy="50" r="7" fill="#ff5a45"/><circle cx="32" cy="53" r="5" fill="#1546a0"/><circle cx="88" cy="53" r="5" fill="#1546a0"/></svg>';

  async function mostrarFimDeJogo(partidaId) {
    var tela = document.getElementById('tela-fim');
    var titulo = document.getElementById('fim-titulo');
    var podio = document.getElementById('podio-container');
    var jogadores = await Memoria.listarJogadoresAtivos(database, partidaId);
    if (partidaAtualId !== partidaId) return;
    var ordem = Memoria.classificar(jogadores);
    var ganhou = ordem.filter(function (l) { return l.lugar === 1; });
    var nomes = ganhou.map(function (l) { return l.jogador.nome || 'Jogador'; });
    var frase = !ganhou.length ? 'Fim de jogo!'
      : ganhou.length === 1 ? nomes[0] + ' venceu!'
        : ganhou.length <= 3 ? 'Empate! ' + Memoria.listarNomes(nomes) + ' venceram!'
          : 'Empate entre ' + ganhou.length + '!';
    titulo.textContent = frase;
    titulo.classList.toggle('longo', frase.length > 16);
    titulo.classList.remove('chegou');
    podio.replaceChildren();
    podio.classList.toggle('empate', ganhou.length > 1);
    tela.querySelectorAll('.abertura').forEach(function (a) { a.remove(); });

    var ranking = document.getElementById('ranking-final-lista');
    ranking.replaceChildren();
    ordem.forEach(function (linha) {
      var item = document.createElement('div');
      item.className = 'ranking-final-item' + (linha.lugar === 1 ? ' vence' : '');
      item.innerHTML = '<div class="ranking-final-pos"></div><div class="ranking-final-nome"></div><div class="ranking-final-pares"></div>';
      item.querySelector('.ranking-final-pos').textContent = linha.lugar + 'º';
      item.querySelector('.ranking-final-nome').textContent = linha.jogador.nome || 'Jogador';
      item.querySelector('.ranking-final-pares').textContent = Memoria.plural(linha.pares);
      item.insertBefore(Memoria.fotoDe(linha.jogador, 'ranking-final-foto'), item.children[1]);
      ranking.appendChild(item);
    });

    function montarPodio() {
      if (partidaAtualId !== partidaId || !tela.classList.contains('ativa')) return;
      // quem ganhou no meio, os outros dos lados
      var sobe = ordem.filter(function (l, i) { return i < 3 || l.lugar === 1; });
      var arrumado = [];
      sobe.forEach(function (l, i) { if (i % 2) arrumado.unshift(l); else arrumado.push(l); });
      arrumado.forEach(function (linha) {
        var lugar = document.createElement('div');
        lugar.className = 'podio-lugar lugar-' + linha.lugar + (linha.lugar === 1 ? ' vence' : '');
        lugar.style.animationDelay = (linha.lugar === 1 ? 0 : linha.lugar * .18) + 's';
        lugar.innerHTML = '<div class="podio-quadro"></div><div class="podio-nome"></div><div class="podio-pares"></div><div class="podio-base"><b></b></div>';
        var quadro = lugar.querySelector('.podio-quadro');
        quadro.appendChild(Memoria.fotoDe(linha.jogador, 'podio-foto'));
        if (linha.lugar === 1) {
          var coroa = document.createElement('div');
          coroa.className = 'coroa';
          coroa.style.animationDelay = '.75s';
          coroa.innerHTML = COROA;
          quadro.appendChild(coroa);
        }
        lugar.querySelector('.podio-nome').textContent = linha.jogador.nome || 'Jogador';
        lugar.querySelector('.podio-pares').textContent = Memoria.plural(linha.pares);
        lugar.querySelector('.podio-base b').textContent = String(linha.lugar);
        podio.appendChild(lugar);
      });
      tela.classList.remove('abrindo');
      titulo.classList.add('chegou');
      Festa.confete({ quantos: 180 });
      Festa.fogos(24000);
      // a festa volta de tempos em tempos enquanto a tela estiver aberta
      clearInterval(mostrarFimDeJogo.volta);
      mostrarFimDeJogo.volta = setInterval(function () {
        if (!tela.classList.contains('ativa')) { clearInterval(mostrarFimDeJogo.volta); return; }
        Festa.confete({ quantos: 90 });
        Festa.fogos(5000);
      }, 32000);
    }

    mostrarTela('tela-fim');
    Memoria.anunciar(frase);
    if (Memoria.prefereMenosMovimento() || !ganhou.length) { montarPodio(); return; }
    tela.classList.add('abrindo');
    Sons.vitoria();
    var abertura = document.createElement('div');
    abertura.className = 'abertura';
    abertura.innerHTML = '<div class="giro"><div class="tras"></div></div>';
    abertura.firstChild.appendChild(Memoria.fotoDe(ganhou[0].jogador, 'cara'));
    tela.querySelector('.palco').appendChild(abertura);
    setTimeout(function () { Festa.confete({ x: .34, y: .5, quantos: 120 }); }, 2000);
    setTimeout(function () { abertura.remove(); montarPodio(); }, 3100);
  }



  async function encerrarPartida(partidaId) {
    if (!window.confirm('Encerrar esta partida? Os jogadores saem do jogo, mas as fotos continuam disponíveis para uma próxima.')) return;
    try {
      await database.ref('partidas/' + partidaId).update({ ativa: false, jogando: false });
      await database.ref('tabuleiro/' + partidaId).remove();
      await database.ref('jogada_atual/' + partidaId).remove();
      await database.ref('ultima_jogada/' + partidaId).remove();
      var snap = await database.ref('jogadores').once('value');
      var remocoes = [];
      snap.forEach(function (child) {
        var jogador = child.val();
        if (jogador && jogador.partidaId === partidaId) remocoes.push(child.ref.remove());
      });
      await Promise.all(remocoes);
      if (partidaAtualId === partidaId) voltarConfig();
      Memoria.mostrarToast('Partida encerrada.');
    } catch (error) {
      console.error(error);
      Memoria.mostrarToast(Memoria.mensagemErro(error));
    }
  }

  function encerrarPartidaAtual() {
    if (partidaAtualId) encerrarPartida(partidaAtualId);
  }

  function voltarConfig() {
    limparJogo();
    partidaAtualId = null;
    mostrarTela('tela-config');
  }

  async function jogarNovamente() {
    if (!partidaAtualId) return;
    var id = partidaAtualId;
    try {
      var partidaSnap = await database.ref('partidas/' + id).once('value');
      var partida = partidaSnap.val();
      if (!partida || !partida.fotos) return;
      await reiniciarMesa(partida);
      abrirJogo(id);
    } catch (error) {
      console.error(error);
      Memoria.mostrarToast(Memoria.mensagemErro(error));
    }
  }

  function novaPartida() {
    partidaAtualId = null;
    voltarConfig();
  }

  async function resetarTudo() {
    if (!window.confirm('Isso apaga TODAS as partidas da família, inclusive as antigas. Tem certeza?')) return;
    if (!window.confirm('Última confirmação: as partidas e os jogadores serão removidos. As fotos do Storage não são apagadas.')) return;
    try {
      await database.ref('partidas').remove();
      await database.ref('jogadores').remove();
      await database.ref('tabuleiro').remove();
      await database.ref('jogada_atual').remove();
      await database.ref('ultima_jogada').remove();
      FotoGrande.limpar();
      Memoria.mostrarToast('Tudo foi resetado.');
      voltarConfig();
    } catch (error) {
      console.error(error);
      Memoria.mostrarToast(Memoria.mensagemErro(error));
    }
  }

  function mostrarTela(telaId) {
    document.querySelectorAll('.tela').forEach(function (tela) { tela.classList.toggle('ativa', tela.id === telaId); });
    DjZito.encaixar();
  }

  function pintarSons() {
    document.getElementById('btn-sons').textContent = Sons.ligado() ? 'Sons: ligados' : 'Sons: desligados';
  }
  function alternarSons() { Sons.alternar(); pintarSons(); Sons.virar(); }

  function pendurarLuzes() {
    var varal = document.getElementById('varal');
    var fio = '';
    for (var v = 0; v < 4; v++) fio += (v ? '' : 'M0 8') + ' Q' + (12.5 + v * 25) + ' 62 ' + (25 + v * 25) + ' 8';
    varal.innerHTML = '<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="' + fio + '" fill="none" stroke="#04122f" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>';
    for (var i = 0; i < 24; i++) {
      var t = (i % 6 + .5) / 6, luz = document.createElement('i');
      luz.style.left = 'calc(' + ((Math.floor(i / 6) + t) * 25) + '% - .42rem)';
      luz.style.top = (((1 - t) * (1 - t) * 8 + 2 * (1 - t) * t * 62 + t * t * 8) * .07 + .1) + 'rem';
      luz.style.animationDelay = (-(i * 1.7) % 4) + 's';
      varal.appendChild(luz);
    }
  }

  function prepararModal() {
    var modal = document.getElementById('modal-fotos');
    modal.addEventListener('click', function (evento) {
      if (evento.target === modal) fecharFotosAnteriores();
    });
    document.addEventListener('keydown', function (evento) {
      if (evento.key === 'Escape' && modal.classList.contains('ativa')) fecharFotosAnteriores();
    });
  }

  async function iniciar() {
    pendurarLuzes();
    pintarSons();
    DjZito.iniciar();
    // o navegador só solta som depois de um toque na página
    document.addEventListener('pointerup', Sons.acordar, { once: true });
    document.addEventListener('keyup', Sons.acordar, { once: true });
    try {
      var servicos = Memoria.iniciarFirebase();
      database = servicos.database;
      storage = servicos.storage;
    } catch (error) {
      mostrarBanner('Não foi possível carregar o Firebase. Verifique a internet e atualize a página.');
      return;
    }
    Memoria.observarConexao(database, document.getElementById('status-conexao'));
    prepararUpload();
    prepararModal();
    atualizarContador();
    carregarPartidas();
    var storageOk = await Memoria.storageDisponivel(storage);
    if (!storageOk) {
      var aviso = document.getElementById('aviso-storage');
      if (aviso) {
        aviso.hidden = false;
        aviso.textContent = 'As fotos antigas do Firebase Storage não abrem porque a cobrança do projeto está desativada. Dá para jogar do mesmo jeito: as fotos novas ficam salvas na partida.';
      }
    }
  }

  window.selecionarNivel = selecionarNivel;
  window.atualizarTempo = atualizarTempo;
  window.criarPartida = criarPartida;
  window.abrirFotosAnteriores = abrirFotosAnteriores;
  window.fecharFotosAnteriores = fecharFotosAnteriores;
  window.usarFotosSelecionadas = usarFotosSelecionadas;
  window.iniciarJogo = iniciarJogo;
  window.abrirJogo = abrirJogo;
  window.encerrarPartida = encerrarPartida;
  window.encerrarPartidaAtual = encerrarPartidaAtual;
  window.voltarConfig = voltarConfig;
  window.jogarNovamente = jogarNovamente;
  window.novaPartida = novaPartida;
  window.resetarTudo = resetarTudo;
  window.alternarSons = alternarSons;

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})();
