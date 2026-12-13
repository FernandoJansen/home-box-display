
const store = abrirStore();
const $ = (sel) => document.querySelector(sel);

let rascunho = null;        // programação em edição (objeto normalizado)
let diaAtual = diaSugerido();
let alterado = false;       // há mudanças não salvas?
let salvando = false;

document.querySelectorAll('[data-nome-box]').forEach((el) => (el.textContent = CONFIG.nomeBox));
$('#modo').textContent = store.modo === 'local' ? 'Modo local (teste)' : 'Online';
ligarDialogos();

// ---------------------------------------------------------------------
// Login
// ---------------------------------------------------------------------
async function iniciar() {
  if (store.precisaLogin && !(await store.usuario())) {
    $('#tela-login').hidden = false;
    return;
  }
  $('#tela-login').hidden = true;
  $('#btn-sair').hidden = !store.precisaLogin;
  await carregarTudo();
  $('#tela-admin').hidden = false;
}

$('#form-login').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const f = new FormData(ev.target);
  const erro = $('#erro-login');
  erro.hidden = true;
  try {
    await store.entrar(f.get('email'), f.get('senha'));
    await iniciar();
  } catch (e) {
    erro.textContent = 'Não foi possível entrar: ' + e.message;
    erro.hidden = false;
  }
});

$('#btn-sair').addEventListener('click', async () => {
  if (alterado && !confirm('Há alterações não salvas. Sair mesmo assim?')) return;
  await store.sair();
  location.reload();
});

// ---------------------------------------------------------------------
// Carregamento
// ---------------------------------------------------------------------
async function carregarTudo() {
  try {
    const [r, p] = await Promise.all([store.carregar('rascunho'), store.carregar('publicada')]);
    // Sem rascunho, parte da semana publicada (ou de uma programação vazia).
    rascunho = normalizar(r?.dados ?? p?.dados);
    mostrarStatusPublicada(p);
    marcarSalvo(r?.atualizadoEm ?? null);
    renderizar();
  } catch (e) {
    toast('Erro ao carregar: ' + e.message, true);
  }
}

function mostrarStatusPublicada(p) {
  $('#btn-descartar').disabled = !p;
  $('#status-publicada').textContent = p
    ? `${p.dados?.semana || 'semana sem nome'} · publicada em ${formatarData(p.atualizadoEm)}`
    : 'nenhuma semana publicada ainda';
}

function marcarSalvo(quando) {
  alterado = false;
  const el = $('#status-rascunho');
  el.className = 'etiqueta ok';
  el.textContent = quando ? `salvo em ${formatarData(quando)}` : 'sem alterações';
}

function marcarAlterado() {
  if (alterado) return;
  alterado = true;
  const el = $('#status-rascunho');
  el.className = 'etiqueta alerta';
  el.textContent = 'alterações não salvas';
}

// ---------------------------------------------------------------------
// Renderização
// ---------------------------------------------------------------------
function renderizar() {
  $('#semana').value = rascunho.semana;
  renderizarAbas();
  renderizarBlocos();
}

function renderizarAbas() {
  const nav = $('#abas');
  nav.replaceChildren(...DIAS.map((d) => {
    const b = document.createElement('button');
    b.className = 'aba';
    b.role = 'tab';
    b.setAttribute('aria-selected', String(d.id === diaAtual));
    b.textContent = d.nome;
    // Um ponto por etapa: vermelho quando a etapa tem conteúdo.
    const pontos = document.createElement('span');
    pontos.className = 'pontos';
    for (const e of ETAPAS) {
      const i = document.createElement('i');
      if (rascunho.dias[d.id].blocos[e.id].conteudo.trim()) i.className = 'cheio';
      pontos.append(i);
    }
    b.append(pontos);
    b.addEventListener('click', () => {
      diaAtual = d.id;
      renderizarAbas();
      renderizarBlocos();
    });
    return b;
  }));
}

const EXEMPLOS = {
  warmup: '2 rounds\n10 Air Squats\n10 Push-ups\n200m Run',
  skill: 'Back Squat\n5 x 5 @ 75%\n\nDescanso 2 min',
  metcon: '21 - 15 - 9\nThrusters 43/30 kg\nPull-ups',
};

function renderizarBlocos() {
  const tpl = $('#tpl-bloco');
  const dia = rascunho.dias[diaAtual];
  $('#blocos').replaceChildren(...ETAPAS.map((etapa, i) => {
    const el = tpl.content.firstElementChild.cloneNode(true);
    const bloco = dia.blocos[etapa.id];
    el.querySelector('.bloco-num').textContent = String(i + 1).padStart(2, '0');
    el.querySelector('.bloco-titulo').textContent = etapa.titulo;
    el.querySelector('.bloco-desc').textContent = etapa.descricao;

    const formato = el.querySelector('.bloco-formato');
    const conteudo = el.querySelector('.bloco-conteudo');
    const info = el.querySelector('.bloco-info');
    formato.value = bloco.formato;
    formato.placeholder = i === 2 ? "Ex.: FOR TIME · CAP 12'" : i === 1 ? 'Ex.: EMOM 10' : 'Ex.: 2 ROUNDS';
    conteudo.value = bloco.conteudo;
    conteudo.placeholder = EXEMPLOS[etapa.id];

    const atualizarInfo = () => {
      const linhas = bloco.conteudo ? bloco.conteudo.split('\n').length : 0;
      info.textContent = `${linhas} linha${linhas === 1 ? '' : 's'}`;
      // Acima de ~14 linhas a letra na TV fica pequena para ler de longe.
      info.classList.toggle('alerta', linhas > 14);
      if (linhas > 14) info.textContent += ' · muito texto para leitura à distância';
    };
    atualizarInfo();

    formato.addEventListener('input', () => { bloco.formato = formato.value; marcarAlterado(); });
    conteudo.addEventListener('input', () => {
      bloco.conteudo = conteudo.value;
      atualizarInfo();
      marcarAlterado();
      renderizarAbas();
    });
    return el;
  }));
}

$('#semana').addEventListener('input', (ev) => { rascunho.semana = ev.target.value; marcarAlterado(); });

// ---------------------------------------------------------------------
// Ações
// ---------------------------------------------------------------------
async function salvar() {
  if (salvando) return false;
  salvando = true;
  try {
    const quando = await store.salvarRascunho(rascunho);
    marcarSalvo(quando);
    toast('Rascunho salvo');
    return true;
  } catch (e) {
    toast('Erro ao salvar: ' + e.message, true);
    return false;
  } finally {
    salvando = false;
  }
}

$('#btn-salvar').addEventListener('click', salvar);
document.addEventListener('keydown', (ev) => {
  if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 's') {
    ev.preventDefault();
    salvar();
  }
});

$('#btn-preview').addEventListener('click', async () => {
  // A prévia lê o rascunho salvo, então salva antes se necessário.
  if (alterado && !(await salvar())) return;
  window.open(`tv.html?previa=1&dia=${diaAtual}`, 'hbd-previa');
});

$('#btn-publicar').addEventListener('click', () => {
  const vazios = DIAS.flatMap((d) => ETAPAS
    .filter((e) => !rascunho.dias[d.id].blocos[e.id].conteudo.trim())
    .map((e) => `${d.curto} ${e.titulo}`));
  const p = $('#dlg-publicar p');
  p.querySelector('.aviso-vazios')?.remove();
  if (vazios.length) {
    const s = document.createElement('span');
    s.className = 'aviso-vazios';
    s.style.cssText = 'display:block;margin-top:.75rem;color:#ffd36b';
    s.textContent = `Atenção: ${vazios.length} etapa(s) vazia(s): ${vazios.join(', ')}.`;
    p.append(s);
  }
  $('#dlg-publicar').showModal();
});

$('#btn-confirmar-publicar').addEventListener('click', async () => {
  const btn = $('#btn-confirmar-publicar');
  btn.disabled = true;
  try {
    const quando = await store.publicar(rascunho);
    marcarSalvo(quando);
    mostrarStatusPublicada({ dados: rascunho, atualizadoEm: quando });
    $('#dlg-publicar').close();
    toast('Nova semana publicada');
  } catch (e) {
    toast('Erro ao publicar: ' + e.message, true);
  } finally {
    btn.disabled = false;
  }
});

$('#btn-descartar').addEventListener('click', () => $('#dlg-descartar').showModal());
$('#btn-confirmar-descartar').addEventListener('click', async () => {
  try {
    const p = await store.carregar('publicada');
    rascunho = normalizar(p?.dados);
    const quando = await store.salvarRascunho(rascunho);
    marcarSalvo(quando);
    renderizar();
    $('#dlg-descartar').close();
    toast('Rascunho igual à semana publicada');
  } catch (e) {
    toast('Erro: ' + e.message, true);
  }
});

// Aviso do navegador ao fechar a aba com alterações pendentes.
window.addEventListener('beforeunload', (ev) => {
  if (alterado) ev.preventDefault();
});

iniciar();
