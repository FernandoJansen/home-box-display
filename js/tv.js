
const $ = (sel) => document.querySelector(sel);
const store = abrirStore();
const params = new URLSearchParams(location.search);
const modoPrevia = params.has('previa');

document.querySelectorAll('[data-nome-box]').forEach((el) => (el.textContent = CONFIG.nomeBox));

// Estado exibido. etapa = -1 mostra a tela de espera.
let estado = { dia: diaSugerido(), etapa: -1, blocos: null };

// ---------------------------------------------------------------------
// Renderização
// ---------------------------------------------------------------------
function render(anterior) {
  const emEspera = estado.etapa < 0 || !estado.blocos;
  $('#espera').hidden = !emEspera;
  $('#etapa').hidden = emEspera;
  $('#progresso').hidden = emEspera;
  $('#espera-dia').textContent = nomeDia(estado.dia);

  const chaveFoto = emEspera ? 'espera' : ETAPAS[estado.etapa].id;
  trocarFotos(CONFIG.fotos[chaveFoto] ?? {});

  if (!emEspera) {
    const etapa = ETAPAS[estado.etapa];
    const bloco = estado.blocos[etapa.id] ?? { formato: '', conteudo: '' };
    $('#etapa-topo').textContent = `${nomeDia(estado.dia)} · Etapa ${estado.etapa + 1} de ${ETAPAS.length}`;
    $('#etapa-titulo').textContent = etapa.titulo;
    $('#etapa-formato').textContent = bloco.formato;
    renderConteudo(bloco.conteudo);
    document.querySelectorAll('#progresso i').forEach((i, n) => {
      i.className = n < estado.etapa ? 'feito' : n === estado.etapa ? 'atual' : '';
    });
  }

  // Só anima quando a cena realmente mudou.
  const mudou = !anterior || anterior.etapa !== estado.etapa || anterior.dia !== estado.dia;
  if (mudou) {
    const cena = emEspera ? $('#espera') : $('#etapa');
    cena.classList.remove('animar');
    void cena.offsetWidth; // força reflow para reiniciar a animação CSS
    cena.classList.add('animar');
  }
}

// Linha começando com quantidade ("10 Air Squats", "5x5 @ 75%") ganha número em destaque.
const RE_QTD = /^(\d[\dx×/.,:'"%\-]*\s*(?:m|km|kg|cal|reps?|min|s|seg)?)(\s+.*)$/i;

function renderConteudo(texto) {
  const caixa = $('#etapa-conteudo');
  const linhas = texto.replace(/\s+$/, '').split('\n');
  caixa.replaceChildren(...linhas.map((linha) => {
    const div = document.createElement('div');
    if (!linha.trim()) {
      div.className = 'vazio';
      return div;
    }
    div.className = 'linha';
    const m = linha.match(RE_QTD);
    if (m) {
      const b = document.createElement('b');
      b.textContent = m[1];
      div.append(b, document.createTextNode(m[2]));
    } else {
      div.textContent = linha; // textContent: nunca interpreta HTML vindo do banco
    }
    return div;
  }));
  ajustarFonte();
}

/**
 * Busca binária do maior tamanho de fonte (em vh) em que o texto cabe na área.
 * Mais robusto que fórmula fixa porque considera quebras de linha reais.
 */
function ajustarFonte() {
  const caixa = $('#etapa-conteudo');
  const cabe = () => caixa.scrollHeight <= caixa.clientHeight + 1 && caixa.scrollWidth <= caixa.clientWidth + 1;
  let min = 1.8, max = 7.5;
  caixa.style.fontSize = `${max}vh`;
  if (cabe()) return;
  for (let i = 0; i < 12; i++) {
    const meio = (min + max) / 2;
    caixa.style.fontSize = `${meio}vh`;
    if (cabe()) min = meio; else max = meio;
  }
  caixa.style.fontSize = `${min}vh`;
}
window.addEventListener('resize', () => { if (estado.etapa >= 0) ajustarFonte(); });
// Fontes web carregam depois do primeiro desenho; reajusta quando chegarem.
document.fonts?.ready.then(() => { if (estado.etapa >= 0) ajustarFonte(); });

let fotosAtuais = '';
function trocarFotos(fotos) {
  const chave = JSON.stringify(fotos);
  if (chave === fotosAtuais) return;
  fotosAtuais = chave;
  for (const lado of ['esquerda', 'direita']) {
    const fig = $(`.foto.${lado}`);
    const src = fotos[lado];
    fig.classList.add('trocando');
    setTimeout(() => {
      if (!src) { fig.hidden = true; return; }
      const img = fig.querySelector('img');
      img.onload = () => { fig.hidden = false; fig.classList.remove('trocando'); };
      img.onerror = () => { fig.hidden = true; };
      img.src = src;
    }, 250);
  }
}

function aplicar(novo) {
  const anterior = estado;
  estado = { ...estado, ...novo };
  estado.etapa = Math.max(-1, Math.min(ETAPAS.length - 1, estado.etapa));
  render(anterior);
}

// ---------------------------------------------------------------------
// Modo prévia (aberto pela administração): lê o rascunho, navega pelo teclado
// ---------------------------------------------------------------------
async function iniciarPrevia() {
  $('#selo-previa').hidden = false;
  $('#espera-codigo').hidden = true;
  const r = await store.carregar('rascunho');
  const prog = normalizar(r?.dados);
  const dia = params.get('dia') || diaSugerido();
  aplicar({ dia, etapa: 0, blocos: prog.dias[dia]?.blocos ?? null });
}

// ---------------------------------------------------------------------
// Modo TV: gera código, escuta o tablet
// ---------------------------------------------------------------------
function obterCodigo() {
  let codigo = localStorage.getItem('hbd:codigo-tv');
  if (!/^\d{4}$/.test(codigo ?? '')) {
    // crypto.getRandomValues: aleatório criptográfico, evita códigos previsíveis.
    const n = crypto.getRandomValues(new Uint16Array(1))[0] % 9000 + 1000;
    codigo = String(n);
    localStorage.setItem('hbd:codigo-tv', codigo);
  }
  return codigo;
}

function iniciarTV() {
  const codigo = obterCodigo();
  $('#codigo').textContent = codigo;

  const canal = store.canal(codigo, (msg) => {
    if (!msg || typeof msg !== 'object') return;
    if (msg.tipo === 'ping') canal.enviar({ tipo: 'pong' });
    if (msg.tipo === 'estado') {
      $('#espera-codigo').classList.add('pareado');
      // Normaliza o que chegou pela rede: campos ausentes viram texto vazio.
      const dia = String(msg.dia);
      const prog = normalizar({ dias: { [dia]: { blocos: msg.blocos } } });
      aplicar({
        dia,
        etapa: Number.isInteger(msg.etapa) ? msg.etapa : -1,
        blocos: prog.dias[dia]?.blocos ?? null,
      });
    }
  }, (status) => {
    // Ao conectar (ou reconectar), pede ao tablet o estado atual.
    if (status === 'conectado') canal.enviar({ tipo: 'ola' });
  });

  render();
}

// Teclado: setas também funcionam na TV (útil com controle remoto/teclado sem fio).
document.addEventListener('keydown', (ev) => {
  if (!estado.blocos) return;
  if (ev.key === 'ArrowRight' || ev.key === 'PageDown' || ev.key === ' ') aplicar({ etapa: estado.etapa + 1 });
  if (ev.key === 'ArrowLeft' || ev.key === 'PageUp') aplicar({ etapa: estado.etapa - 1 });
});

// Primeiro clique/toque: tela cheia e impede a TV de apagar a tela.
let wakeLock = null;
async function manterTelaLigada() {
  try { wakeLock = await navigator.wakeLock?.request('screen'); } catch { /* não suportado */ }
}
document.addEventListener('click', () => {
  if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
  manterTelaLigada();
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && wakeLock) manterTelaLigada();
});

if (modoPrevia) iniciarPrevia(); else iniciarTV();
