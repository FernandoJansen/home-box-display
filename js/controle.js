
const $ = (sel) => document.querySelector(sel);
const store = abrirStore();
document.querySelectorAll('[data-nome-box]').forEach((el) => (el.textContent = CONFIG.nomeBox));

// Estado do controle. Fica salvo no aparelho para sobreviver a um recarregamento.
const salvo = JSON.parse(localStorage.getItem('hbd:controle') ?? '{}');
let codigo = /^\d{4}$/.test(salvo.codigo ?? '') ? salvo.codigo : null;
// O dia salvo só vale se for de hoje; num novo dia, sugere o treino do dia.
const hoje = new Date().toDateString();
let dia = salvo.data === hoje && DIAS.some((d) => d.id === salvo.dia) ? salvo.dia : diaSugerido();
let etapa = salvo.data === hoje && Number.isInteger(salvo.etapa) ? salvo.etapa : -1;

let programacao = null;   // semana publicada
let canal = null;
let timerPong = null;

const persistir = () => localStorage.setItem('hbd:controle', JSON.stringify({ codigo, dia, etapa, data: hoje }));

// ---------------------------------------------------------------------
// Programação publicada
// ---------------------------------------------------------------------
async function carregarProgramacao() {
  try {
    const p = await store.carregar('publicada');
    programacao = p ? normalizar(p.dados) : null;
    $('#semana').textContent = programacao
      ? (programacao.semana ? `Semana: ${programacao.semana}` : '')
      : 'Nenhuma semana publicada. Publique pela administração.';
    render();
    enviarEstado();
  } catch (e) {
    toast('Erro ao carregar a programação: ' + e.message, true);
  }
}

const blocosDoDia = () => programacao?.dias[dia]?.blocos ?? null;

// ---------------------------------------------------------------------
// Conexão com a TV
// ---------------------------------------------------------------------
function conectar(novoCodigo) {
  canal?.fechar();
  codigo = novoCodigo;
  persistir();
  definirConexao('aguardando', 'Procurando TV…');
  canal = store.canal(codigo, (msg) => {
    if (msg?.tipo === 'pong' || msg?.tipo === 'ola') {
      clearTimeout(timerPong);
      definirConexao('ok', 'TV conectada');
    }
    // A TV abriu ou reconectou: manda o que deve estar na tela.
    if (msg?.tipo === 'ola') enviarEstado();
  }, (status) => {
    if (status === 'conectado') pingar();
    if (status === 'erro') definirConexao('', 'Falha na conexão');
  });
  render();
}

function pingar() {
  if (!canal) return;
  canal.enviar({ tipo: 'ping' });
  clearTimeout(timerPong);
  timerPong = setTimeout(() => definirConexao('aguardando', 'TV não respondeu'), 4000);
}
// Verificação periódica enquanto o app está aberto.
setInterval(() => { if (document.visibilityState === 'visible') pingar(); }, 15000);

function definirConexao(classe, texto) {
  const el = $('#conexao');
  el.className = 'conexao ' + classe;
  el.querySelector('span').textContent = texto;
}

function enviarEstado() {
  if (!canal) return;
  // Envia o conteúdo do dia junto: a TV não precisa consultar o banco.
  canal.enviar({ tipo: 'estado', dia, etapa, blocos: blocosDoDia() });
}

// ---------------------------------------------------------------------
// Ações
// ---------------------------------------------------------------------
function irPara(novaEtapa) {
  etapa = Math.max(-1, Math.min(ETAPAS.length - 1, novaEtapa));
  persistir();
  render();
  enviarEstado();
  navigator.vibrate?.(15); // retorno tátil curto em celulares Android
}

$('#form-codigo').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const v = $('#codigo').value.trim();
  if (!/^\d{4}$/.test(v)) { toast('O código tem 4 números', true); return; }
  conectar(v);
});
$('#btn-trocar').addEventListener('click', () => {
  canal?.fechar();
  canal = null;
  codigo = null;
  persistir();
  definirConexao('', 'Sem TV');
  render();
  $('#codigo').focus();
});
$('#btn-anterior').addEventListener('click', () => irPara(etapa - 1));
$('#btn-proximo').addEventListener('click', () => irPara(etapa + 1));
$('#btn-espera').addEventListener('click', () => irPara(-1));
$('#btn-recarregar').addEventListener('click', async () => {
  await carregarProgramacao();
  toast('Programação atualizada');
});

// Ao voltar para o app (tablet bloqueado/desbloqueado), confere conexão e dados.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') { pingar(); carregarProgramacao(); }
});

// ---------------------------------------------------------------------
// Renderização
// ---------------------------------------------------------------------
function render() {
  $('#form-codigo').hidden = Boolean(codigo);
  $('#pareado').hidden = !codigo;
  $('#codigo-atual').textContent = codigo ?? '';

  $('#dias').replaceChildren(...DIAS.map((d) => {
    const b = document.createElement('button');
    b.className = 'dia';
    b.role = 'radio';
    b.setAttribute('aria-checked', String(d.id === dia));
    b.textContent = d.nome;
    b.addEventListener('click', () => {
      if (d.id === dia) return;
      dia = d.id;
      etapa = -1; // trocar de dia volta para a espera
      persistir();
      render();
      enviarEstado();
    });
    return b;
  }));

  const blocos = blocosDoDia();
  $('#etapas').replaceChildren(...ETAPAS.map((e, i) => {
    const b = document.createElement('button');
    b.className = 'etapa' + (i === etapa ? ' atual' : '');
    const num = Object.assign(document.createElement('span'), { className: 'num', textContent: i + 1 });
    const nome = Object.assign(document.createElement('span'), { className: 'nome', textContent: e.titulo });
    const extra = document.createElement('span');
    const bloco = blocos?.[e.id];
    if (!bloco?.conteudo.trim()) Object.assign(extra, { className: 'vazia', textContent: 'vazia' });
    else Object.assign(extra, { className: 'formato', textContent: bloco.formato });
    b.append(num, nome, extra);
    b.addEventListener('click', () => irPara(i));
    return b;
  }));

  const semDados = !blocos;
  $('#btn-anterior').disabled = semDados || etapa < 0;
  $('#btn-proximo').disabled = semDados || etapa >= ETAPAS.length - 1;
  $('#btn-proximo').textContent = etapa < 0 ? 'Iniciar ▶' : 'Próximo ▶';
  $('#btn-espera').disabled = etapa < 0;

  if (etapa < 0 || semDados) {
    $('#previa-titulo').textContent = 'Tela de espera';
    $('#previa-formato').textContent = '';
    $('#previa-conteudo').textContent = '';
  } else {
    const e = ETAPAS[etapa];
    $('#previa-titulo').textContent = `${etapa + 1}. ${e.titulo}`;
    $('#previa-formato').textContent = blocos[e.id].formato;
    $('#previa-conteudo').textContent = blocos[e.id].conteudo;
  }
}

render();
if (codigo) conectar(codigo);
carregarProgramacao();
