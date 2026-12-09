// Adaptador de dados LOCAL (modo demonstração): guarda tudo no navegador.
// Mesma interface do firebase-store.js, então as telas não sabem qual está em uso.

import { gerarSeed, gerarAulasSeed, gerarProfessoresSeed } from './seed.js';
import { novaQuantidade, efeitoNoEstoque } from '../core/stock.js';

const CHAVE = 'labestoque:v1';
const novoId = () => (globalThis.crypto?.randomUUID?.().replace(/-/g, '').slice(0, 16)) ||
  (Date.now().toString(36) + Math.random().toString(36).slice(2, 8));
const copia = (x) => JSON.parse(JSON.stringify(x));

const CHAVE_SESSAO = 'labestoque:professor-logado';

export function createLocalStore(storage = safeStorage(), sessao = safeSession()) {
  let db = carregar();
  // No modo demonstração não existe login de verdade: "entrar como professor" só liga uma chave na sessão.
  let professor = sessao.getItem(CHAVE_SESSAO) === '1';
  const ouvintes = new Set();

  function carregar() {
    try {
      const bruto = storage.getItem(CHAVE);
      if (bruto) {
        const dados = JSON.parse(bruto);
        if (!dados.aulas) dados.aulas = gerarAulasSeed(); // migração: versão 1 não tinha agenda
        if (!dados.professores) dados.professores = gerarProfessoresSeed(); // migração: versão 2 não tinha professores
        if (!dados.contagens) dados.contagens = []; // migração: versão 4 não tinha contagem
        return dados;
      }
    } catch { /* sem storage */ }
    const s = gerarSeed();
    try { storage.setItem(CHAVE, JSON.stringify(s)); } catch { /* ignora */ }
    return s;
  }
  function salvar() {
    try { storage.setItem(CHAVE, JSON.stringify(db)); }
    catch (e) { throw new Error('O armazenamento do navegador encheu (provavelmente fotos). Remova algumas fotos.'); }
    ouvintes.forEach((fn) => fn());
  }

  return {
    modo: 'demo',
    usuario: () => ({ nome: professor ? 'Professor (demonstração)' : 'Aluno', admin: professor }),
    podeEditar: () => professor,
    async entrarAdmin() { professor = true; sessao.setItem(CHAVE_SESSAO, '1'); return true; },
    async sair() { professor = false; sessao.setItem(CHAVE_SESSAO, '0'); },

    async listarProfessores() { return copia(db.professores).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')); },
    async salvarProfessor(p) {
      const dados = { ativo: true, ...copia(p) };
      if (!dados.id) dados.id = novoId();
      const idx = db.professores.findIndex((x) => x.id === dados.id);
      if (idx >= 0) db.professores[idx] = dados; else db.professores.push(dados);
      salvar();
      return dados.id;
    },
    async excluirProfessor(id) { db.professores = db.professores.filter((x) => x.id !== id); salvar(); },

    async listarItens() { return copia(db.itens); },
    async obterItem(id) { const i = db.itens.find((x) => x.id === id); return i ? copia(i) : null; },
    async salvarItem(item) {
      const dados = { ...item, atualizadoEm: Date.now() };
      if (dados.id) {
        const idx = db.itens.findIndex((x) => x.id === dados.id);
        if (idx >= 0) db.itens[idx] = { ...db.itens[idx], ...dados };
        else db.itens.push(dados);
      } else { dados.id = novoId(); dados.criadoEm = Date.now(); db.itens.push(dados); }
      salvar();
      return dados.id;
    },
    async excluirItem(id) {
      db.itens = db.itens.filter((x) => x.id !== id);
      delete db.fotos[id];
      salvar();
    },

    async listarMovimentos({ itemId, desde, incluirAnulados = false } = {}) {
      let lista = itemId ? db.movimentos.filter((m) => m.itemId === itemId) : db.movimentos;
      if (desde && !itemId) lista = lista.filter((m) => m.data >= desde);
      if (!incluirAnulados) lista = lista.filter((m) => !m.anulado);
      return copia(lista).sort((a, b) => b.data.localeCompare(a.data) || (b.criadoEm || 0) - (a.criadoEm || 0));
    },
    /** Aplica o movimento e ajusta a quantidade do item de forma atômica. */
    async registrarMovimento(mov) {
      const item = db.itens.find((x) => x.id === mov.itemId);
      if (!item) throw new Error('Item não encontrado.');
      const nova = novaQuantidade(item.qtd, mov.tipo, mov.qtd);
      if (nova < 0) throw new Error(`Estoque insuficiente (há ${item.qtd}).`);
      const qtdAntes = item.qtd;
      item.qtd = nova;
      if (mov.tipo === 'entrada' && mov.precoUnit != null) item.precoUnit = mov.precoUnit;
      item.atualizadoEm = Date.now();
      const id = novoId();
      db.movimentos.push({ ...mov, id, itemNome: item.nome, qtdAntes, criadoEm: Date.now() });
      salvar();
      return id;
    },
    /** Anula um registro e devolve a quantidade ao que era (mesma regra do Firebase). */
    async anularMovimento(id, motivo = 'Desfeito por quem registrou') {
      const m = db.movimentos.find((x) => x.id === id);
      if (!m) throw new Error('Registro não encontrado.');
      if (m.anulado) throw new Error('Este registro já foi anulado.');
      const item = db.itens.find((x) => x.id === m.itemId);
      const efeito = efeitoNoEstoque(m);
      if (item && item.qtd - efeito < 0) throw new Error('Não dá para anular: o estoque ficaria negativo.');
      if (item) { item.qtd -= efeito; item.atualizadoEm = Date.now(); }
      Object.assign(m, { anulado: true, anuladoEm: Date.now(), motivoAnulacao: motivo });
      salvar();
    },

    async listarContagens() { return copia(db.contagens || []).sort((a, b) => b.data.localeCompare(a.data)); },
    async salvarContagem(c) {
      const dados = { ...copia(c), id: novoId(), criadoEm: Date.now() };
      (db.contagens ||= []).push(dados);
      salvar();
      return dados.id;
    },

    async listarExperimentos() { return copia(db.experimentos); },
    async salvarExperimento(exp) {
      const dados = copia(exp);
      if (!dados.id) dados.id = novoId();
      const idx = db.experimentos.findIndex((x) => x.id === dados.id);
      if (idx >= 0) db.experimentos[idx] = dados; else db.experimentos.push(dados);
      salvar();
      return dados.id;
    },
    async excluirExperimento(id) { db.experimentos = db.experimentos.filter((x) => x.id !== id); salvar(); },

    async listarAulas() { return copia(db.aulas).sort((a, b) => a.data.localeCompare(b.data)); },
    async salvarAula(aula) {
      const dados = copia(aula);
      if (!dados.id) dados.id = novoId();
      const idx = db.aulas.findIndex((x) => x.id === dados.id);
      if (idx >= 0) db.aulas[idx] = dados; else db.aulas.push(dados);
      salvar();
      return dados.id;
    },
    async excluirAula(id) { db.aulas = db.aulas.filter((x) => x.id !== id); salvar(); },

    async salvarFoto(id, dataUrl) { db.fotos[id] = dataUrl; salvar(); },
    async obterFoto(id) { return db.fotos[id] || null; },
    async removerFoto(id) { delete db.fotos[id]; salvar(); },

    observar(fn) { ouvintes.add(fn); return () => ouvintes.delete(fn); },
    async restaurarExemplo() { db = gerarSeed(); salvar(); },
  };
}

function safeSession() {
  try { const s = globalThis.sessionStorage; s.getItem('x'); return s; }
  catch { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; }
}

function safeStorage() {
  try { const s = globalThis.localStorage; s.getItem('x'); return s; }
  catch {
    const m = new Map();
    return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  }
}
