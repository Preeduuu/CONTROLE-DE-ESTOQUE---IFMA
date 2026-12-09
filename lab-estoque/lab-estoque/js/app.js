// Roteador por hash + controle dos dois modos do app (v3):
//  - ALUNO (sem login): só a tela de registro, sem menu.
//  - PROFESSOR (com cadastro): o app inteiro, em 4 seções (Início, Estoque, Aulas, Registros).

import { getStore } from './data/store.js';
import { $, $$, esc, toast, confirmar } from './ui/dom.js';
import { enviarFila, filaPendente } from './data/fila.js';

const PAGINAS = {
  painel: () => import('./pages/painel.js'),
  registrar: () => import('./pages/registrar.js'),
  itens: () => import('./pages/itens.js'),
  aulas: () => import('./pages/aulas.js'),
  experimentos: () => import('./pages/experimentos.js'),
  historico: () => import('./pages/historico.js'),
  relatorio: () => import('./pages/relatorio.js'),
  professores: () => import('./pages/professores.js'),
  qr: () => import('./pages/qr.js'),
  contagem: () => import('./pages/contagem.js'),
};
const ROTAS_ALUNO = new Set(['registrar']);
// Telas que aparecem como parte de outra seção do menu (Roteiros fica dentro de Aulas).
const SECAO_DO_MENU = { experimentos: 'aulas', historico: 'relatorio', contagem: 'itens' };

let limparAnterior = null;
let store;

function lerRota() {
  const h = decodeURIComponent(location.hash.slice(1));
  const [nome, ...resto] = h.split('-');
  return PAGINAS[nome] ? { nome, param: resto.join('-') || null } : { nome: null, param: null };
}

async function navegar() {
  const professor = store.podeEditar();
  document.body.classList.toggle('modo-aluno', !professor);
  let { nome, param } = lerRota();
  if (!nome) nome = professor ? 'painel' : 'registrar';
  // aluno só registra: qualquer outra tela leva ao registro
  if (!professor && !ROTAS_ALUNO.has(nome)) { nome = 'registrar'; param = null; }

  const secao = SECAO_DO_MENU[nome] || nome;
  $$('[data-rota]').forEach((a) => (a.dataset.rota === secao ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  // diálogos de uma tela não podem sobrar por cima da próxima
  document.querySelectorAll('dialog').forEach((d) => { if (d.open) d.close(); d.remove(); });
  if (typeof limparAnterior === 'function') limparAnterior();
  limparAnterior = null;
  const main = $('#app');
  main.innerHTML = '<p class="muted">Carregando…</p>';
  try {
    const mod = await PAGINAS[nome]();
    limparAnterior = await mod.render(main, store, param, { entrar, sair });
  } catch (e) {
    console.error(e);
    main.innerHTML = `<div class="erros">Erro ao abrir a tela: ${esc(e.message)}</div>`;
  }
  window.scrollTo(0, 0);
}

async function entrar() {
  try {
    const ok = await store.entrarAdmin();
    if (!ok) { toast(`Esta conta ainda não está cadastrada como professor. Código (UID): ${store.usuario().uid}`); return; }
    atualizarTopo();
    irPara('painel');
  } catch { toast('Login cancelado ou bloqueado pelo navegador.'); }
}

async function sair() {
  await store.sair();
  atualizarTopo();
  irPara('registrar');
}

// Muda de tela; se já está no endereço certo, o navegador não avisa a troca, então redesenha à mão.
function irPara(rota) {
  if (location.hash === `#${rota}`) navegar(); else location.hash = `#${rota}`;
}

function atualizarTopo() {
  const u = store.usuario();
  const demo = store.modo === 'demo';
  $('#quem').innerHTML = u.admin ? `${esc(u.nome)}<br><button type="button" class="link" id="sair-lateral" style="padding:0">Sair</button>` : '';
  $('#sair-lateral')?.addEventListener('click', sair);

  const el = $('#aviso');
  if (!demo) { el.innerHTML = ''; return; }
  el.innerHTML = u.admin
    ? `<div><span>Modo demonstração: dados de exemplo salvos só neste navegador.</span>
        <button type="button" class="link" id="restaurar">Restaurar dados de exemplo</button></div>`
    : `<div><span>Modo demonstração. Esta é a tela que o aluno vê ao ler o QR Code. Toque em “Sou professor” para ver o resto.</span></div>`;
  $('#restaurar')?.addEventListener('click', async () => {
    if (await confirmar('Apagar o que você registrou aqui e voltar aos dados de exemplo?', { ok: 'Restaurar', perigo: true })) {
      await store.restaurarExemplo(); toast('Dados de exemplo restaurados.'); navegar();
    }
  });
}

/** Tema claro/escuro: começa seguindo o celular; o botão fixa a escolha. */
function temaAtual() {
  const t = document.documentElement.dataset.theme;
  if (t) return t === 'dark' ? 'escuro' : 'claro';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'escuro' : 'claro';
}
function rotularTema() {
  const proximo = temaAtual() === 'escuro' ? 'claro' : 'escuro';
  $$('.trocar-tema').forEach((b) => { b.textContent = `Tema ${proximo}`; b.setAttribute('aria-label', `Mudar para o tema ${proximo}`); });
}
function trocarTema() {
  const novo = temaAtual() === 'escuro' ? 'claro' : 'escuro';
  document.documentElement.dataset.theme = novo === 'escuro' ? 'dark' : 'light';
  try { localStorage.setItem('labestoque:tema', novo); } catch { /* ok */ }
  rotularTema();
  window.dispatchEvent(new Event('resize')); // gráficos redesenham com as cores novas
}
$$('.trocar-tema').forEach((b) => b.addEventListener('click', trocarTema));

// App instalável (PWA): só no site publicado (https). Em ambientes que não permitem, apenas não instala.
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
rotularTema();

(async () => {
  try {
    store = await getStore();
  } catch (e) {
    console.error(e);
    $('#app').innerHTML = `<div class="erros">Não foi possível conectar ao banco de dados: ${esc(e.message)}</div>`;
    return;
  }
  atualizarTopo();
  // Registros guardados sem internet: envia ao abrir o app e sempre que a conexão voltar.
  const tentarFila = async () => {
    if (!filaPendente().length) return;
    const r = await enviarFila(store);
    if (r.enviados) toast(`${r.enviados} ${r.enviados === 1 ? 'registro guardado foi enviado' : 'registros guardados foram enviados'}.`);
  };
  window.addEventListener('online', tentarFila);
  tentarFila();
  $('#sou-professor').addEventListener('click', entrar);
  window.addEventListener('hashchange', navegar);
  navegar();
})();
