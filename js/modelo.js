// Estrutura fixa dos treinos: dias e etapas. Compartilhada pelas três telas.

const DIAS = [
  { id: 'seg', nome: 'Segunda', curto: 'SEG', diaSemana: 1 },
  { id: 'qua', nome: 'Quarta',  curto: 'QUA', diaSemana: 3 },
  { id: 'sex', nome: 'Sexta',   curto: 'SEX', diaSemana: 5 },
];

const ETAPAS = [
  { id: 'warmup', titulo: 'WARM UP',          descricao: 'Preparação e aquecimento' },
  { id: 'skill',  titulo: 'SKILL / STRENGTH', descricao: 'Técnica, habilidade ou força' },
  { id: 'metcon', titulo: 'METCON',           descricao: 'Condicionamento metabólico' },
];

/** Programação vazia no formato salvo no banco. */
function programacaoVazia() {
  const dias = {};
  for (const d of DIAS) {
    dias[d.id] = {
      blocos: Object.fromEntries(ETAPAS.map((e) => [e.id, { formato: '', conteudo: '' }])),
    };
  }
  return { semana: '', dias };
}

/**
 * Garante que um objeto vindo do banco tenha todos os campos esperados.
 * Protege contra dados antigos/incompletos sem quebrar as telas.
 */
function normalizar(prog) {
  const base = programacaoVazia();
  if (!prog || typeof prog !== 'object') return base;
  base.semana = typeof prog.semana === 'string' ? prog.semana : '';
  for (const d of DIAS) {
    for (const e of ETAPAS) {
      const b = prog.dias?.[d.id]?.blocos?.[e.id];
      if (b) {
        base.dias[d.id].blocos[e.id] = {
          formato: String(b.formato ?? ''),
          conteudo: String(b.conteudo ?? ''),
        };
      }
    }
  }
  return base;
}

/** Dia de treino sugerido para hoje: o próprio dia, ou o próximo dia de treino. */
function diaSugerido(data = new Date()) {
  const hoje = data.getDay();
  return (DIAS.find((d) => d.diaSemana >= hoje) ?? DIAS[0]).id;
}

const nomeDia = (id) => DIAS.find((d) => d.id === id)?.nome ?? '';
