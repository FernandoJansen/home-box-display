// =====================================================================
// CAMADA DE DADOS
// As telas só conversam com o objeto retornado por abrirStore().
// Existem duas implementações com a mesma interface:
//   - local:    localStorage + BroadcastChannel (teste no mesmo navegador)
//   - supabase: tabela "programacao" + Realtime Broadcast (produção)
//
// Interface:
//   modo                         'local' | 'supabase'
//   precisaLogin                 true se a administração exige login
//   usuario()                    -> {email} | null
//   entrar(email, senha) / sair()
//   carregar(tipo)               tipo = 'rascunho' | 'publicada'
//                                -> { dados, atualizadoEm } | null
//   salvarRascunho(dados)        -> atualizadoEm (ISO)
//   publicar(dados)              -> atualizadoEm (ISO). Rascunho e publicada
//                                   passam a ser iguais.
//   canal(codigo, aoReceber, aoMudarStatus)
//                                -> { enviar(msg), fechar() }
//                                   Canal efêmero TV <-> tablet. Nada é gravado.
// =====================================================================


const usaSupabase = Boolean(CONFIG.supabaseUrl && CONFIG.supabaseAnonKey);

let instancia = null;
function abrirStore() {
  instancia ??= usaSupabase ? criarSupabase() : criarLocal();
  return instancia;
}

// ---------------------------------------------------------------------
// MODO LOCAL
// ---------------------------------------------------------------------
function criarLocal() {
  const chave = (tipo) => `hbd:${tipo}`;
  const ler = (tipo) => {
    try { return JSON.parse(localStorage.getItem(chave(tipo))); } catch { return null; }
  };
  const gravar = (tipo, dados) => {
    const atualizadoEm = new Date().toISOString();
    localStorage.setItem(chave(tipo), JSON.stringify({ dados, atualizadoEm }));
    return atualizadoEm;
  };

  return {
    modo: 'local',
    precisaLogin: false,
    async usuario() { return { email: 'modo local' }; },
    async entrar() {},
    async sair() {},
    async carregar(tipo) { return ler(tipo); },
    async salvarRascunho(dados) { return gravar('rascunho', dados); },
    async publicar(dados) {
      const t = gravar('publicada', dados);
      gravar('rascunho', dados);
      return t;
    },
    canal(codigo, aoReceber, aoMudarStatus = () => {}) {
      // BroadcastChannel entrega mensagens entre abas da mesma origem.
      const bc = new BroadcastChannel(`hbd-tv-${codigo}`);
      bc.onmessage = (ev) => aoReceber(ev.data);
      queueMicrotask(() => aoMudarStatus('conectado'));
      return {
        enviar: (msg) => bc.postMessage(msg),
        fechar: () => bc.close(),
      };
    },
  };
}

// ---------------------------------------------------------------------
// MODO SUPABASE
// ---------------------------------------------------------------------
function criarSupabase() {
  // Import dinâmico: o SDK só é baixado quando o Supabase está configurado.
  // "+esm" faz o jsDelivr servir o pacote como módulo ES, sem build.
  const clientePromise = import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm')
    .then(({ createClient }) => createClient(CONFIG.supabaseUrl, CONFIG.supabaseAnonKey));

  const verificar = ({ data, error }) => {
    if (error) throw new Error(error.message);
    return data;
  };

  return {
    modo: 'supabase',
    precisaLogin: true,

    async usuario() {
      const sb = await clientePromise;
      const { data } = await sb.auth.getSession();
      return data.session?.user ?? null;
    },
    async entrar(email, senha) {
      const sb = await clientePromise;
      verificar(await sb.auth.signInWithPassword({ email, password: senha }));
    },
    async sair() {
      const sb = await clientePromise;
      await sb.auth.signOut();
    },

    async carregar(tipo) {
      const sb = await clientePromise;
      const linha = verificar(await sb
        .from('programacao')
        .select('dados, atualizado_em')
        .eq('tipo', tipo)
        .maybeSingle());
      return linha ? { dados: linha.dados, atualizadoEm: linha.atualizado_em } : null;
    },

    async salvarRascunho(dados) {
      const sb = await clientePromise;
      const linha = verificar(await sb
        .from('programacao')
        .upsert({ tipo: 'rascunho', dados, atualizado_em: new Date().toISOString() })
        .select('atualizado_em')
        .single());
      return linha.atualizado_em;
    },

    async publicar(dados) {
      // Função SQL: grava rascunho e publicada na mesma transação.
      const sb = await clientePromise;
      return verificar(await sb.rpc('publicar_semana', { p_dados: dados }));
    },

    canal(codigo, aoReceber, aoMudarStatus = () => {}) {
      let ch = null;
      let fechado = false;
      const fila = [];
      clientePromise.then((sb) => {
        if (fechado) return;
        // Broadcast: mensagens efêmeras entre clientes, sem passar pelo banco.
        // self:false evita receber a própria mensagem.
        ch = sb.channel(`hbd-tv-${codigo}`, { config: { broadcast: { self: false } } });
        ch.on('broadcast', { event: 'msg' }, ({ payload }) => aoReceber(payload));
        ch.subscribe((status) => {
          if (status === 'SUBSCRIBED') {
            aoMudarStatus('conectado');
            while (fila.length) enviarAgora(fila.shift());
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
            aoMudarStatus('erro');
          } else if (status === 'CLOSED') {
            aoMudarStatus('desconectado');
          }
        });
      });
      const enviarAgora = (msg) => ch.send({ type: 'broadcast', event: 'msg', payload: msg });
      return {
        enviar(msg) {
          if (ch?.state === 'joined') enviarAgora(msg);
          else fila.push(msg);
        },
        fechar() {
          fechado = true;
          clientePromise.then((sb) => ch && sb.removeChannel(ch));
        },
      };
    },
  };
}
