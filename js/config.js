// =====================================================================
// CONFIGURAÇÃO DO HOME BOX DISPLAY
// Este é o único arquivo que você precisa editar para configurar o sistema.
// =====================================================================

const CONFIG = {
  // Nome que aparece na TV e no topo das telas.
  nomeBox: 'HOME BOX',

  // ---------------------------------------------------------------
  // SUPABASE
  // Deixe vazio para usar o modo local (localStorage), que só sincroniza
  // abas do MESMO navegador. Serve para testar no computador.
  // Com URL e chave preenchidas, o sistema passa a usar o Supabase e
  // TV/tablet sincronizam pela internet.
  //
  // A "anon key" (publishable key) é pública por natureza: ela vai para o
  // navegador de qualquer forma. A proteção dos dados é feita pelas
  // políticas RLS definidas em supabase/schema.sql.
  // NUNCA coloque aqui a service_role key.
  // ---------------------------------------------------------------
  supabaseUrl: 'https://eryjqfrgseaarbnhnznt.supabase.co',
  supabaseAnonKey: 'sb_publishable_-WBF9bov1FXZEsnrWhImUg_ceQ0YH5K',

  // ---------------------------------------------------------------
  // FOTOS DOS ATLETAS (arquivos dentro de assets/atletas/)
  // Uma foto por lado em cada etapa. Use null para não mostrar foto.
  // Para trocar, coloque o arquivo em assets/atletas/ e ajuste o caminho aqui.
  // ---------------------------------------------------------------
  fotos: {
    espera:  { esquerda: 'assets/atletas/sandbag-atleta-f.jpg', direita: 'assets/atletas/sandbag-atleta-m.jpg' },
    warmup:  { esquerda: 'assets/atletas/corrida-dupla.jpg',    direita: null },
    skill:   { esquerda: null,                                  direita: 'assets/atletas/wallball.jpg' },
    metcon:  { esquerda: 'assets/atletas/corrida-atleta.jpg',   direita: 'assets/atletas/sled.jpg' },
  },

};
