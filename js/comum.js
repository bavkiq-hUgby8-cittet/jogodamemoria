(function (global) {
  'use strict';

  var firebaseConfig = {
    apiKey: 'AIzaSyCwU3iGOAk1p4AHQe3EpYrShx5zzSe4S5Q',
    authDomain: 'jogodamemoria-61432.firebaseapp.com',
    databaseURL: 'https://jogodamemoria-61432-default-rtdb.firebaseio.com',
    projectId: 'jogodamemoria-61432',
    storageBucket: 'jogodamemoria-61432.firebasestorage.app',
    messagingSenderId: '131881486944',
    appId: '1:131881486944:web:653271faeb8ab0f5e25105'
  };

  var storageOk;

  function escaparHtml(valor) {
    return String(valor == null ? '' : valor)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function idCurto() {
    return Math.random().toString(36).slice(2, 11);
  }

  function nomeNivel(nivel) {
    if (nivel === 'facil') return 'Fácil';
    if (nivel === 'medio') return 'Médio';
    if (nivel === 'dificil') return 'Difícil';
    return nivel || '';
  }

  function gerarAvatarPadrao(nome) {
    var inicial = nome ? String(nome).charAt(0).toUpperCase() : '?';
    if (!/^[0-9A-Za-zÀ-ÿ]$/.test(inicial)) inicial = '?';
    // cada nome tem sempre a mesma cor
    var tons = [['#ffb42e', '#0a2658'], ['#ff5a45', '#fff'], ['#16a36f', '#fff'], ['#6ea6ea', '#0a2658'], ['#8d4fc4', '#fff'], ['#f8f4e9', '#1546a0']];
    var soma = 0;
    String(nome || '').split('').forEach(function (c) { soma += c.charCodeAt(0); });
    var tom = tons[soma % tons.length];
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="' + tom[0] + '"/><text x="50" y="69" text-anchor="middle" fill="' + tom[1] + '" font-size="54" font-weight="800" font-family="Unbounded,sans-serif">' + inicial + '</text></svg>';
    return 'data:image/svg+xml,' + encodeURIComponent(svg);
  }

  function mensagemErro(error) {
    var code = (error && error.code) || '';
    var msg = (error && error.message) || String(error || '');
    if (code === 'PERMISSION_DENIED' || /permission_denied|Permission denied/i.test(msg)) {
      return 'O Firebase bloqueou esta ação. Confira as regras do Realtime Database.';
    }
    if (/billing account/i.test(msg) || code === 'storage/unauthorized' || code === 'storage/unknown') {
      return 'O armazenamento de fotos do Firebase não aceitou o envio. A foto foi guardada na própria partida.';
    }
    if (msg === 'formato') {
      return 'Não consegui abrir essa foto. Use JPG, PNG ou WebP.';
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return 'Sem internet. Confira a conexão e tente de novo.';
    }
    return 'Não foi possível concluir. Tente de novo.';
  }

  function iniciarFirebase() {
    if (typeof firebase === 'undefined') {
      throw new Error('firebase-ausente');
    }
    if (!firebase.apps.length) firebase.initializeApp(firebaseConfig);
    return {
      database: firebase.database(),
      storage: firebase.storage()
    };
  }

  function observarConexao(database, elemento) {
    if (!elemento) return;
    database.ref('.info/connected').on('value', function (snap) {
      var online = snap.val() === true;
      elemento.hidden = online;
      elemento.textContent = online ? '' : 'Conexão instável. Tentando reconectar…';
    });
  }

  function mostrarToast(texto) {
    var el = document.getElementById('toast');
    if (!el) return;
    el.textContent = texto;
    el.classList.add('visivel');
    clearTimeout(mostrarToast._t);
    mostrarToast._t = setTimeout(function () {
      el.classList.remove('visivel');
    }, 4600);
  }

  function anunciar(texto) {
    var el = document.getElementById('anuncio');
    if (el) el.textContent = texto;
  }

  function esperar(ms) {
    return new Promise(function (resolve) {
      setTimeout(resolve, ms);
    });
  }

  function redimensionarImagem(file, maxW, maxH, qualidade) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onerror = function () { reject(new Error('leitura')); };
      reader.onload = function () {
        var img = new Image();
        img.onload = function () {
          var largura = img.width;
          var altura = img.height;
          var proporcao = Math.min(maxW / largura, maxH / altura, 1);
          largura = Math.max(1, Math.round(largura * proporcao));
          altura = Math.max(1, Math.round(altura * proporcao));
          var canvas = document.createElement('canvas');
          canvas.width = largura;
          canvas.height = altura;
          var ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, largura, altura);
          ctx.drawImage(img, 0, 0, largura, altura);
          canvas.toBlob(function (blob) {
            if (!blob) reject(new Error('blob'));
            else resolve(blob);
          }, 'image/jpeg', qualidade);
        };
        img.onerror = function () { reject(new Error('formato')); };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function blobParaDataUrl(blob) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(reader.result); };
      reader.onerror = function () { reject(new Error('leitura')); };
      reader.readAsDataURL(blob);
    });
  }

  async function storageDisponivel(storage) {
    if (storageOk !== undefined) return storageOk;
    try {
      var lista = await Promise.race([
        storage.ref('memorias').listAll(),
        esperar(7000).then(function () { throw new Error('timeout'); })
      ]);
      if (!lista.items.length) {
        storageOk = false;
        return false;
      }
      await Promise.race([
        lista.items[0].getDownloadURL(),
        esperar(7000).then(function () { throw new Error('timeout'); })
      ]);
      storageOk = true;
    } catch (error) {
      storageOk = false;
    }
    return storageOk;
  }

  async function guardarFoto(storage, file, pasta, maxW, maxH) {
    var blob = await redimensionarImagem(file, maxW, maxH, 0.66);
    var dataUrl = await blobParaDataUrl(blob);
    var ok = await storageDisponivel(storage);
    if (!ok) return { url: dataUrl, embutida: true };
    try {
      var caminho = pasta + '/' + Date.now() + '_' + idCurto() + '.jpg';
      var ref = storage.ref(caminho);
      await Promise.race([
        ref.put(blob, { contentType: 'image/jpeg' }),
        esperar(8000).then(function () { throw new Error('timeout'); })
      ]);
      var url = await ref.getDownloadURL();
      return { url: url, embutida: false };
    } catch (error) {
      storageOk = false;
      return { url: dataUrl, embutida: true };
    }
  }

  function urlDaCarta(carta, fotos) {
    if (!carta) return '';
    if (carta.fotoUrl) return carta.fotoUrl;
    if (carta.fotoId != null && fotos && fotos[carta.fotoId]) return fotos[carta.fotoId];
    return '';
  }

  function mesmaFoto(a, b) {
    if (!a || !b) return false;
    if (a.fotoId != null && b.fotoId != null) return String(a.fotoId) === String(b.fotoId);
    return !!(a.fotoUrl && a.fotoUrl === b.fotoUrl);
  }

  function embaralhar(array) {
    var arr = array.slice();
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function criarTabuleiro(fotos) {
    var cartas = {};
    var ids = [];
    fotos.forEach(function (foto, idx) {
      var curta = typeof foto === 'string' && foto.length < 400;
      ['a', 'b'].forEach(function (lado) {
        var id = 'c' + idx + '_' + lado;
        var carta = { id: id, fotoId: idx, encontrada: false };
        if (curta) carta.fotoUrl = foto;
        cartas[id] = carta;
        ids.push(id);
      });
    });
    return { cartas: cartas, posicoes: embaralhar(ids) };
  }

  async function incrementarNumero(database, caminho) {
    var ref = database.ref(caminho);
    await ref.once('value');
    var resultado = await ref.transaction(function (valor) {
      return (valor || 0) + 1;
    });
    return resultado.snapshot.val() || 0;
  }

  function jogadoresDaPartida(snapshot, partidaId) {
    var lista = [];
    if (!snapshot) return lista;
    snapshot.forEach(function (child) {
      var jogador = child.val();
      if (jogador && jogador.partidaId === partidaId && jogador.ativo) {
        lista.push(Object.assign({ id: child.key }, jogador));
      }
    });
    lista.sort(function (a, b) {
      return (a.ordem || 0) - (b.ordem || 0) || String(a.id).localeCompare(String(b.id));
    });
    return lista;
  }

  async function listarJogadoresAtivos(database, partidaId) {
    var snap = await database.ref('jogadores').once('value');
    return jogadoresDaPartida(snap, partidaId);
  }

  async function reivindicarJogada(database, partidaId, predicado, marca) {
    var ref = database.ref('jogada_atual/' + partidaId);
    await ref.once('value');
    var tx = await ref.transaction(function (atual) {
      if (atual == null) return atual;
      if (atual.encerrada) return;
      if (!predicado(atual)) return;
      atual.encerrada = marca;
      return atual;
    });
    if (!tx.committed) return null;
    var valor = tx.snapshot.val();
    if (!valor || valor.encerrada !== marca) return null;
    return valor;
  }

  /* ---------- fim de uma jogada ----------
     Um aparelho marca a jogada como encerrada e faz o resto (pontos, aviso, próxima vez). Se ele cair no meio
     (tela bloqueada, internet), outro retoma: por isso cada passo pode ser repetido sem contar duas vezes. */
  var PRAZO = 3000;      // quem encerrou tem esse tempo para terminar
  var ESPERA = 3800;     // depois disso, sem sair do lugar, outro aparelho assume

  function mesmaJogada(a, b) {
    return !!a && !!b && a.jogadorId === b.jogadorId && a.inicioJogada === b.inicioJogada
      && comoLista(a.cartasViradas).join() === comoLista(b.cartasViradas).join();
  }

  // a próxima pessoa na ordem, mesmo que a atual tenha saído da partida
  async function proximoJogador(database, partidaId, atualId) {
    var snap = await database.ref('jogadores').once('value');
    var todos = [];
    snap.forEach(function (child) {
      var j = child.val();
      if (j && j.partidaId === partidaId) todos.push({ id: child.key, ordem: j.ordem || 0, ativo: !!j.ativo });
    });
    todos.sort(function (a, b) { return a.ordem - b.ordem || (b.id === atualId) - (a.id === atualId) || String(a.id).localeCompare(String(b.id)); });
    var onde = todos.map(function (j) { return j.id; }).indexOf(atualId);
    for (var i = 1; i <= todos.length; i++) {
      var j = todos[(onde + i + todos.length) % todos.length];
      if (j.ativo) return j.id;
    }
    return null;
  }

  // só troca se a jogada encerrada ainda for a mesma: um aparelho atrasado não desfaz o que já andou
  async function abrirJogada(database, partidaId, jogada, jogadorId) {
    var ref = database.ref('jogada_atual/' + partidaId);
    var tx = await ref.transaction(function (atual) {
      if (atual == null) return atual;
      if (!atual.encerrada || !mesmaJogada(atual, jogada)) return;
      return { jogadorId: jogadorId, cartasViradas: [], inicioJogada: Date.now() };
    });
    return tx.committed && !!tx.snapshot.val();
  }

  async function marcarPar(database, partidaId, jogada, chave, cartas, tab) {
    // as cartas já estavam marcadas: alguém começou antes. Se os pontos já batem com os pares achados, ele já contou
    if (cartas[0].encontrada && cartas[1].encontrada) {
      var snap = await database.ref('jogadores').once('value');
      var soma = 0;
      snap.forEach(function (child) { var j = child.val(); if (j && j.partidaId === partidaId) soma += j.pares || 0; });
      if (soma >= contarPares(tab)) return;
    }
    await Promise.all(cartas.map(function (c) {
      return database.ref('tabuleiro/' + partidaId + '/cartas/' + c.id + '/encontrada').set(true);
    }));
    await database.ref('jogadores/' + jogada.jogadorId).transaction(function (j) {
      if (j == null) return j;
      if (j.marcou && j.marcou[chave]) return;
      j.marcou = j.marcou || {};
      j.marcou[chave] = true;
      j.pares = (j.pares || 0) + 1;
      return j;
    });
  }

  function contarPares(tab) {
    return Object.keys(tab.cartas).filter(function (id) { return tab.cartas[id].encontrada; }).length / 2;
  }

  // devolve 'acerto', 'erro', 'tempo' ou 'pulou'; null se não deu para terminar (outro aparelho retoma)
  async function concluirJogada(database, partidaId, jogada) {
    var comeco = Date.now();
    function noPrazo() { if (Date.now() - comeco > PRAZO) throw new Error('fora do prazo'); }
    try {
      var viradas = comoLista(jogada.cartasViradas).slice(0, 2);
      var tipo = jogada.encerrada === 'pulada' ? 'pulou' : 'tempo';
      var tab = null;
      var cartas = null;
      if (jogada.encerrada === 'resolvida') {
        tab = (await database.ref('tabuleiro/' + partidaId).once('value')).val();
        if (!tab || viradas.length < 2) return null;
        cartas = viradas.map(function (pos) { return tab.cartas[tab.posicoes[pos]]; });
        tipo = mesmaFoto(cartas[0], cartas[1]) ? 'acerto' : 'erro';
        noPrazo();
      }
      var chave = [jogada.inicioJogada].concat(viradas).join('_');
      var aviso = database.ref('ultima_jogada/' + partidaId).transaction(function (u) {
        if (u && u.chave === chave) return;
        return { jogador: jogada.jogadorId, tipo: tipo, posicoes: viradas, timestamp: Date.now(), chave: chave };
      }).then(function (tx) {
        if (tx.committed && tipo !== 'pulou') return incrementarNumero(database, 'partidas/' + partidaId + '/totalJogadas');
      }).catch(function () { /* é só o aviso: o jogo segue */ });

      if (tipo === 'acerto') {
        await marcarPar(database, partidaId, jogada, chave, cartas, tab);
        noPrazo();
        tab = (await database.ref('tabuleiro/' + partidaId).once('value')).val();
        var total = (await database.ref('partidas/' + partidaId + '/totalPares').once('value')).val() || 0;
        noPrazo();
        var achados = contarPares(tab);
        await database.ref('partidas/' + partidaId + '/paresEncontrados').set(achados);
        await aviso;
        noPrazo();
        if (achados >= total) await finalizarPartida(database, partidaId);
        else await abrirJogada(database, partidaId, jogada, jogada.jogadorId);
        return tipo;
      }
      var proximo = await proximoJogador(database, partidaId, jogada.jogadorId);
      if (!proximo) return null;
      noPrazo();
      // primeiro a jogada, que é quem manda; se cair antes de avisar de quem é a vez, qualquer aparelho acerta depois
      if (await abrirJogada(database, partidaId, jogada, proximo)) {
        await database.ref('partidas/' + partidaId + '/vezDoJogador').set(proximo);
      }
      return tipo;
    } catch (error) {
      console.warn('Jogada interrompida; outro aparelho termina.', error && error.message);
      return null;
    }
  }

  async function finalizarPartida(database, partidaId) {
    var ranking = classificar(await listarJogadoresAtivos(database, partidaId));
    var ganhou = ranking.filter(function (l) { return l.lugar === 1; });
    await database.ref('partidas/' + partidaId).update({
      finalizada: true,
      jogando: false,
      vencedor: ganhou.length === 1 ? ganhou[0].jogador.id : null
    });
  }

  // Cada aparelho tem o seu vigia, chamado várias vezes por segundo. Ninguém vira a segunda carta ou o tempo acaba:
  // o primeiro que perceber encerra. Alguém encerrou e sumiu: outro retoma.
  function criarVigia(database, partidaId) {
    var ocupado = false;
    var visto = '';
    var vistoEm = 0;

    function parado(chave, ms) {
      if (visto !== chave) { visto = chave; vistoEm = Date.now(); }
      return Date.now() - vistoEm > ms;
    }

    async function encerrar(pode, marca) {
      var jogada = await reivindicarJogada(database, partidaId, pode, marca);
      return jogada ? concluirJogada(database, partidaId, jogada) : null;
    }

    async function retomar(jogada) {
      var vez = jogada.retomada || 0;
      var tx = await database.ref('jogada_atual/' + partidaId).transaction(function (atual) {
        if (atual == null) return atual;
        if (!atual.encerrada || !mesmaJogada(atual, jogada) || (atual.retomada || 0) !== vez) return;
        atual.retomada = vez + 1;
        return atual;
      });
      var valor = tx.committed && tx.snapshot.val();
      if (valor && valor.encerrada) await concluirJogada(database, partidaId, valor);
    }

    async function olhar(partida, jogada, temGente) {
      if (ocupado || !partida || !jogada || !partida.jogando || partida.finalizada) return;
      var viradas = comoLista(jogada.cartasViradas);
      var fazer = null;
      if (jogada.encerrada) {
        if (parado(['fim', jogada.inicioJogada, jogada.encerrada, jogada.retomada || 0].join(), ESPERA) && temGente) fazer = function () { return retomar(jogada); };
      } else if (viradas.length >= 2) {
        // quem virou costuma resolver; se não resolver, outro resolve
        if (parado(['par', jogada.inicioJogada, viradas.join()].join(), 4500)) fazer = function () { return resolver(viradas.slice(0, 2)); };
      } else if (jogada.jogadorId !== partida.vezDoJogador) {
        if (parado(['vez', jogada.inicioJogada, partida.vezDoJogador].join(), 2500)) fazer = function () {
          return database.ref('partidas/' + partidaId + '/vezDoJogador').set(jogada.jogadorId);
        };
      } else {
        visto = '';
        if (tempoRestante(jogada, partida.tempoPorJogada) <= 0) fazer = function () {
          return encerrar(function (atual) {
            return atual.inicioJogada === jogada.inicioJogada && comoLista(atual.cartasViradas).length < 2
              && tempoRestante(atual, partida.tempoPorJogada) <= 0;
          }, 'tempo');
        };
      }
      if (!fazer) return;
      ocupado = true;
      try { await fazer(); } catch (error) { console.warn('Vigia:', error && error.message); } finally { ocupado = false; visto = ''; }
    }

    function resolver(posicoes) {
      return encerrar(function (atual) {
        var v = comoLista(atual.cartasViradas);
        return v.length >= 2 && v[0] === posicoes[0] && v[1] === posicoes[1];
      }, 'resolvida');
    }

    // passa a vez na hora, mesmo com uma carta aberta ou com a jogada parada; com duas abertas, espera resolver
    async function pular(jogadorId) {
      var tx = await database.ref('jogada_atual/' + partidaId).transaction(function (atual) {
        if (atual == null) return atual;
        if (atual.jogadorId !== jogadorId || atual.encerrada === 'resolvida' || comoLista(atual.cartasViradas).length >= 2) return;
        atual.encerrada = 'pulada';
        return atual;
      });
      var valor = tx.committed && tx.snapshot.val();
      return valor ? concluirJogada(database, partidaId, valor) : null;
    }

    return { olhar: olhar, resolver: resolver, pular: pular };
  }

  function comoLista(valor) {
    if (!valor) return [];
    if (Array.isArray(valor)) return valor.slice();
    if (typeof valor !== 'object') return [];
    return Object.keys(valor).sort(function (a, b) {
      return Number(a) - Number(b);
    }).map(function (chave) { return valor[chave]; });
  }

  function tempoRestante(jogada, tempoPorJogada) {
    var tempo = tempoPorJogada || 10;
    if (!jogada || !jogada.inicioJogada) return tempo;
    var passado = Math.floor((Date.now() - jogada.inicioJogada) / 1000);
    return Math.max(0, tempo - passado);
  }

  function estrelas(quantidade) {
    var n = quantidade || 0;
    if (n <= 0) return '–';
    if (n > 8) return '⭐ × ' + n;
    return '⭐'.repeat(n);
  }

  // Quem empata fica no mesmo lugar: 1º, 1º, 3º
  function classificar(jogadores) {
    var lista = jogadores.slice().sort(function (a, b) { return (b.pares || 0) - (a.pares || 0) || (a.ordem || 0) - (b.ordem || 0); });
    return lista.map(function (j) {
      var acima = lista.filter(function (o) { return (o.pares || 0) > (j.pares || 0); }).length;
      return { jogador: j, lugar: acima + 1, pares: j.pares || 0 };
    });
  }

  function listarNomes(nomes) {
    if (nomes.length < 2) return nomes[0] || '';
    return nomes.slice(0, -1).join(', ') + ' e ' + nomes[nomes.length - 1];
  }

  function plural(n) { return n + (n === 1 ? ' par' : ' pares'); }

  function fotoDe(jogador, classe) {
    var img = document.createElement('img');
    img.className = classe;
    img.alt = '';
    img.src = jogador.foto || gerarAvatarPadrao(jogador.nome);
    img.addEventListener('error', function () { img.src = gerarAvatarPadrao(jogador.nome); }, { once: true });
    return img;
  }

  function prefereMenosMovimento() {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  global.Memoria = {
    escaparHtml: escaparHtml,
    idCurto: idCurto,
    nomeNivel: nomeNivel,
    gerarAvatarPadrao: gerarAvatarPadrao,
    mensagemErro: mensagemErro,
    iniciarFirebase: iniciarFirebase,
    observarConexao: observarConexao,
    mostrarToast: mostrarToast,
    anunciar: anunciar,
    esperar: esperar,
    redimensionarImagem: redimensionarImagem,
    guardarFoto: guardarFoto,
    storageDisponivel: storageDisponivel,
    urlDaCarta: urlDaCarta,
    mesmaFoto: mesmaFoto,
    embaralhar: embaralhar,
    criarTabuleiro: criarTabuleiro,
    incrementarNumero: incrementarNumero,
    jogadoresDaPartida: jogadoresDaPartida,
    listarJogadoresAtivos: listarJogadoresAtivos,
    criarVigia: criarVigia,
    tempoRestante: tempoRestante,
    comoLista: comoLista,
    estrelas: estrelas,
    classificar: classificar,
    listarNomes: listarNomes,
    plural: plural,
    fotoDe: fotoDe,
    prefereMenosMovimento: prefereMenosMovimento
  };
})(window);
