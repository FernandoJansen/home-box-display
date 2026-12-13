// Utilitários de interface compartilhados (admin e controle).

let timerToast = null;
function toast(texto, erro = false) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = texto;
  el.classList.toggle('erro', erro);
  el.classList.add('visivel');
  clearTimeout(timerToast);
  timerToast = setTimeout(() => el.classList.remove('visivel'), erro ? 5000 : 2200);
}

function formatarData(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleString('pt-BR', {
    day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
  });
}

/** Botões com value="cancelar" dentro de <dialog> fecham o diálogo. */
function ligarDialogos() {
  document.querySelectorAll('dialog button[value="cancelar"]').forEach((b) =>
    b.addEventListener('click', () => b.closest('dialog').close()));
}
