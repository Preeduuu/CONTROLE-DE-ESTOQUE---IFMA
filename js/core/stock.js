// Regras de negócio do estoque. Funções puras: sem DOM, sem Firebase.
// Tudo aqui é determinístico e testado em tests/stock.test.js.

import { isoParaMs } from './dates.js';

export const TIPOS = {
  retirada: { label: 'Retirada', sinal: -1, publico: true },
  devolucao: { label: 'Devolução', sinal: +1, publico: true },
  falta: { label: 'Falta', sinal: 0, publico: true },
  avaria: { label: 'Avaria', sinal: -1, publico: true }, // quebrou/queimou: sai do estoque utilizável
  entrada: { label: 'Entrada / compra', sinal: +1, publico: false },
  ajuste: { label: 'Ajuste de inventário', sinal: null, publico: false }, // define a qtd absoluta
};

export const PRIORIDADES = { alta: 0, media: 1, baixa: 2, ok: 3 };
const pior = (a, b) => (PRIORIDADES[a] <= PRIORIDADES[b] ? a : b);

/** Lista de erros legíveis; vazia = movimento válido. */
export function validarMovimento(mov, item) {
  const erros = [];
  if (!item) erros.push('Escolha um item da lista.');
  if (!TIPOS[mov.tipo]) erros.push('Tipo de registro inválido.');
  const minimo = mov.tipo === 'ajuste' ? 0 : 1;
  if (!Number.isInteger(mov.qtd) || mov.qtd < minimo) erros.push(`Quantidade deve ser um número inteiro ≥ ${minimo}.`);
  if (!String(mov.professor || '').trim()) erros.push('Informe o professor responsável.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(mov.data || '')) erros.push('Data inválida.');
  if (item && ['retirada', 'avaria'].includes(mov.tipo) && mov.qtd > item.qtd) {
    erros.push(`Só há ${item.qtd} em estoque. Se faltou material na aula, registre como "Falta".`);
  }
  return erros;
}

/** Quantidade do item depois de aplicar o movimento. */
export function novaQuantidade(qtdAtual, tipo, n) {
  if (tipo === 'ajuste') return n;
  return qtdAtual + TIPOS[tipo].sinal * n;
}

/**
 * Quanto um registro mudou o estoque (+ entrou, − saiu). Serve para ANULAR um registro:
 * a nova quantidade = atual − efeito. No ajuste, usa a quantidade de antes (qtdAntes).
 */
export function efeitoNoEstoque(m) {
  if (m.tipo === 'ajuste') return m.qtd - (m.qtdAntes ?? m.qtd);
  return (TIPOS[m.tipo]?.sinal || 0) * m.qtd;
}

/** Só registros válidos entram nas contas (anulados ficam no histórico, riscados). */
export const validos = (movs) => movs.filter((m) => !m.anulado);

const dentroDe = (mov, dias, agora) => {
  const t = isoParaMs(mov.data);
  return t <= agora + 864e5 && agora - t <= dias * 864e5;
};

/**
 * Demanda dos experimentos ativos por item.
 * Usa o MAIOR pedido entre experimentos (não a soma), porque experimentos
 * acontecem em aulas diferentes e o material volta para o armário.
 */
export function demandaPorItem(experimentos) {
  const mapa = new Map();
  for (const exp of experimentos) {
    if (exp.ativo === false) continue;
    const bancadas = Math.max(1, exp.bancadas || 1);
    for (const m of exp.materiais || []) {
      const precisa = m.qtdPorBancada * bancadas;
      const d = mapa.get(m.itemId) || { qtd: 0, experimentos: [] };
      d.qtd = Math.max(d.qtd, precisa);
      d.experimentos.push({ id: exp.id, nome: exp.nome, qtd: precisa });
      mapa.set(m.itemId, d);
    }
  }
  return mapa;
}

/** Faltas recentes, consumo líquido e gasto de um item a partir do histórico. */
export function estatisticasItem(itemId, movimentosTodos, agora = Date.now()) {
  const movimentos = validos(movimentosTodos);
  let avarias90 = 0;
  let faltas30 = 0, retiradas90 = 0, devolucoes90 = 0, gasto365 = 0, ultimoPreco = null, ultimaCompra = null;
  for (const m of movimentos) {
    if (m.itemId !== itemId) continue;
    if (m.tipo === 'falta' && dentroDe(m, 30, agora)) faltas30 += 1;
    if (dentroDe(m, 90, agora)) {
      if (m.tipo === 'retirada') retiradas90 += m.qtd;
      if (m.tipo === 'devolucao') devolucoes90 += m.qtd;
      if (m.tipo === 'avaria') avarias90 += m.qtd;
    }
    if (m.tipo === 'entrada') {
      if (dentroDe(m, 365, agora)) gasto365 += (m.precoUnit || 0) * m.qtd;
      if (!ultimaCompra || m.data > ultimaCompra) { ultimaCompra = m.data; ultimoPreco = m.precoUnit ?? null; }
    }
  }
  // Consumo líquido = o que saiu e não voltou + o que quebrou.
  const consumo90 = Math.max(0, retiradas90 - devolucoes90) + avarias90;
  return { faltas30, avarias90, consumo90, consumoMensal: consumo90 / 3, gasto365, ultimoPreco, ultimaCompra };
}

/**
 * Mínimo sugerido = (maior demanda de experimento + consumo durante o prazo de compra) × (1 + folga).
 * Serve para calibrar o mínimo cadastrado; não altera nada sozinho.
 */
export function sugerirMinimo({ demandaExp = 0, consumoMensal = 0, prazoCompraMeses = 1, folga = 0.2 }) {
  const base = demandaExp + consumoMensal * prazoCompraMeses;
  return base === 0 ? 0 : Math.ceil(base * (1 + folga));
}

/** Relatório de reposição: uma linha por item, ordenada por prioridade. */
export function relatorioReposicao(itens, experimentos, movimentos, agora = Date.now(), aulas = []) {
  const demanda = demandaPorItem(experimentos);
  const aulasEmRisco = aulasComFalta(aulas, experimentos, itens, agora, 14);
  const linhas = itens.map((item) => {
    const d = demanda.get(item.id) || { qtd: 0, experimentos: [] };
    const st = estatisticasItem(item.id, movimentos, agora);
    const minimo = item.minimo || 0;
    const alvo = Math.max(minimo, d.qtd);
    const sugestao = Math.max(0, alvo - item.qtd);
    const motivos = [];
    let prioridade = 'ok';

    const bloqueados = d.experimentos.filter((e) => item.qtd < e.qtd);
    if (bloqueados.length) {
      prioridade = 'alta';
      motivos.push(`Não dá para: ${bloqueados.map((e) => `${e.nome} (precisa ${e.qtd})`).join('; ')}`);
    }
    for (const a of aulasEmRisco) {
      const f = a.faltando.find((x) => x.itemId === item.id);
      if (f) { prioridade = 'alta'; motivos.push(`Aula de ${a.dataBR} (${a.nome}) precisa de ${f.precisa}`); }
    }
    if (item.qtd === 0 && alvo > 0) { prioridade = 'alta'; motivos.push('Estoque zerado'); }
    if (st.faltas30 >= 2) { prioridade = 'alta'; motivos.push(`${st.faltas30} faltas nos últimos 30 dias`); }
    else if (st.faltas30 === 1) { prioridade = pior(prioridade, 'media'); motivos.push('1 falta nos últimos 30 dias'); }
    if (item.qtd < minimo) { prioridade = pior(prioridade, 'media'); motivos.push(`Abaixo do mínimo (${item.qtd} de ${minimo})`); }
    if (st.avarias90 > 0) motivos.push(`${st.avarias90} com avaria em 90 dias`);

    const minimoSugerido = sugerirMinimo({ demandaExp: d.qtd, consumoMensal: st.consumoMensal });
    // Só sugere revisar quando a diferença passa de 20 % (evita alerta por 1 unidade).
    if (minimoSugerido > Math.ceil(minimo * 1.2)) {
      if (prioridade === 'ok') prioridade = 'baixa';
      motivos.push(`Mínimo cadastrado (${minimo}) parece baixo; sugerido ${minimoSugerido}`);
    }

    const preco = item.precoUnit ?? st.ultimoPreco ?? 0;
    return {
      item, prioridade, motivos, sugestao, alvo,
      demandaExp: d.qtd, experimentos: d.experimentos,
      faltas30: st.faltas30, avarias90: st.avarias90, consumo90: st.consumo90, minimoSugerido,
      custoEstimado: sugestao * preco,
    };
  });

  return linhas.sort((a, b) =>
    PRIORIDADES[a.prioridade] - PRIORIDADES[b.prioridade] ||
    b.custoEstimado - a.custoEstimado ||
    a.item.nome.localeCompare(b.item.nome, 'pt-BR'));
}

/** Dá para montar o experimento com o estoque atual? Quantas bancadas cabem? */
export function viabilidadeExperimento(exp, itensPorId, bancadasOverride) {
  const materiais = exp.materiais || [];
  const bancadas = Math.max(1, bancadasOverride || exp.bancadas || 1);
  let bancadasPossiveis = materiais.length ? Infinity : 0;
  const faltando = [];
  for (const m of materiais) {
    const item = itensPorId.get(m.itemId);
    const tem = item?.qtd ?? 0;
    const precisa = m.qtdPorBancada * bancadas;
    bancadasPossiveis = Math.min(bancadasPossiveis, Math.floor(tem / m.qtdPorBancada));
    if (tem < precisa) faltando.push({ itemId: m.itemId, nome: item?.nome ?? '(item removido)', precisa, tem, falta: precisa - tem });
  }
  return { viavel: materiais.length > 0 && faltando.length === 0, bancadas, bancadasPossiveis, faltando };
}

const dataBR = (iso) => iso.split('-').reverse().slice(0, 2).join('/');

/** Aulas agendadas nos próximos `dias` dias cujo material não fecha. */
export function aulasComFalta(aulas, experimentos, itens, agora = Date.now(), dias = 14) {
  const porId = new Map(itens.map((i) => [i.id, i]));
  const exps = new Map(experimentos.map((e) => [e.id, e]));
  return proximasAulas(aulas, agora, dias)
    .map((a) => {
      const exp = exps.get(a.experimentoId);
      if (!exp) return null;
      const v = viabilidadeExperimento(exp, porId, a.bancadas);
      return v.viavel ? null : { ...a, nome: exp.nome, dataBR: dataBR(a.data), faltando: v.faltando };
    })
    .filter(Boolean);
}

/** Aulas de hoje até `dias` dias à frente, em ordem de data. */
export function proximasAulas(aulas, agora = Date.now(), dias = 60) {
  return aulas
    .filter((a) => {
      const t = isoParaMs(a.data);
      return t >= agora - 864e5 && t <= agora + dias * 864e5; // inclui a aula de hoje
    })
    .sort((a, b) => a.data.localeCompare(b.data));
}

/**
 * "Fora do armário": material NÃO consumível retirado e ainda não devolvido,
 * agrupado por item + professor (ideia do check-in/check-out do Snipe-IT).
 */
export function materialEmUso(itens, movimentosTodos, agora = Date.now()) {
  const movimentos = validos(movimentosTodos);
  const consumivel = new Map(itens.map((i) => [i.id, !!i.consumivel]));
  const nomes = new Map(itens.map((i) => [i.id, i.nome]));
  const grupos = new Map();
  const ordenados = [...movimentos].sort((a, b) => a.data.localeCompare(b.data) || (a.criadoEm || 0) - (b.criadoEm || 0));
  for (const m of ordenados) {
    if (!['retirada', 'devolucao'].includes(m.tipo)) continue;
    if (consumivel.get(m.itemId) !== false) continue; // consumível ou item removido
    const chave = `${m.itemId}|${m.professor}`;
    const g = grupos.get(chave) || { itemId: m.itemId, nome: nomes.get(m.itemId), professor: m.professor, qtd: 0, desde: null };
    if (m.tipo === 'retirada') { if (g.qtd === 0) g.desde = m.data; g.qtd += m.qtd; }
    else g.qtd = Math.max(0, g.qtd - m.qtd);
    if (g.qtd === 0) g.desde = null;
    grupos.set(chave, g);
  }
  return [...grupos.values()]
    .filter((g) => g.qtd > 0)
    .map((g) => ({ ...g, dias: Math.max(0, Math.round((agora - isoParaMs(g.desde)) / 864e5)) }))
    .sort((a, b) => b.dias - a.dias);
}

/** Lista de separação (pick list) do material de uma aula. */
export function listaSeparacao(exp, bancadas, itensPorId) {
  const n = Math.max(1, bancadas || exp.bancadas || 1);
  return (exp.materiais || []).map((m) => {
    const item = itensPorId.get(m.itemId);
    return {
      itemId: m.itemId, nome: item?.nome ?? '(item removido)', local: item?.local || '',
      porBancada: m.qtdPorBancada, total: m.qtdPorBancada * n, tem: item?.qtd ?? 0,
      ok: (item?.qtd ?? 0) >= m.qtdPorBancada * n,
    };
  }).sort((a, b) => a.local.localeCompare(b.local, 'pt-BR') || a.nome.localeCompare(b.nome, 'pt-BR'));
}

/** Texto de pedido de compra pronto para colar no e-mail/ofício (ideia dos "purchase orders" do Sortly). */
export function textoPedidoCompra(linhas, { data, fmtMoeda = (v) => `R$ ${v.toFixed(2)}` } = {}) {
  const itens = linhas.filter((l) => l.sugestao > 0);
  const total = itens.reduce((s, l) => s + l.custoEstimado, 0);
  const grupos = { alta: 'Urgente', media: 'Necessário', baixa: 'Recomendado', ok: 'Recomendado' };
  const corpo = ['alta', 'media', 'baixa'].map((p) => {
    const ls = itens.filter((l) => (p === 'baixa' ? ['baixa', 'ok'].includes(l.prioridade) : l.prioridade === p));
    if (!ls.length) return '';
    return `${grupos[p]}\n` + ls.map((l) =>
      `- ${l.sugestao} ${l.item.unidade || 'un'} — ${l.item.nome}${l.item.especificacoes ? ` (${l.item.especificacoes})` : ''}` +
      `${l.custoEstimado ? `, ${fmtMoeda(l.custoEstimado)}` : ''}\n  Motivo: ${l.motivos[0] || 'reposição'}`).join('\n');
  }).filter(Boolean).join('\n\n');
  return `Pedido de reposição — Laboratório de Eletricidade e Magnetismo\nData: ${data || ''}\n\n${corpo}\n\nTotal estimado: ${fmtMoeda(total)}\n(${itens.length} itens; valores pelo último preço registrado)`;
}

/**
 * Calibração / manutenção por data (ideia dos alertas por data do Sortly).
 * Devolve os itens com data vencida ou vencendo nos próximos `dias` dias, do mais urgente ao menos.
 */
export function calibracoesProximas(itens, agora = Date.now(), dias = 30) {
  return itens
    .filter((i) => /^\d{4}-\d{2}-\d{2}$/.test(i.proximaCalibracao || ''))
    .map((i) => ({ item: i, data: i.proximaCalibracao, faltam: Math.round((isoParaMs(i.proximaCalibracao) - agora) / 864e5) }))
    .filter((c) => c.faltam <= dias)
    .sort((a, b) => a.faltam - b.faltam)
    .map((c) => ({ ...c, vencida: c.faltam < 0 }));
}

/**
 * Contagem periódica (inventário): compara o que o sistema diz com o que foi contado no armário.
 * contados: { itemId: número } — itens sem número não entram na conta.
 * Acurácia = % dos itens contados em que o sistema estava certo.
 */
export function compararContagem(itens, contados) {
  const detalhes = [];
  let itensContados = 0;
  for (const i of itens) {
    const v = contados[i.id];
    if (v === undefined || v === null || v === '' || Number.isNaN(Number(v))) continue;
    itensContados += 1;
    const contado = Number(v);
    if (contado !== i.qtd) detalhes.push({ itemId: i.id, nome: i.nome, sistema: i.qtd, contado, diferenca: contado - i.qtd });
  }
  const divergencias = detalhes.length;
  const acuracia = itensContados ? Math.round(((itensContados - divergencias) / itensContados) * 100) : 0;
  return { itensContados, divergencias, acuracia, detalhes };
}

/**
 * Colunas aceitas na importação de itens por planilha.
 * O nome é comparado sem acento, sem maiúscula, ignorando "*" e o que estiver entre parênteses:
 * "Mínimo (opcional)", "minimo" e "MÍNIMO" são a mesma coluna.
 */
const COLUNAS_IMPORT = {
  nome: 'nome', item: 'nome', material: 'nome',
  categoria: 'categoria', local: 'local', bancada: 'local', armario: 'local', localbancada: 'local',
  quantidade: 'qtd', qtd: 'qtd', estoque: 'qtd',
  minimo: 'minimo', min: 'minimo', estoqueminimo: 'minimo',
  preco: 'precoUnit', precounitario: 'precoUnit', valor: 'precoUnit', valorunitario: 'precoUnit',
  especificacoes: 'especificacoes', especificacao: 'especificacoes', descricao: 'especificacoes',
  patrimonio: 'patrimonio', unidade: 'unidade',
  consumivel: 'consumivel',
  proximacalibracao: 'proximaCalibracao', calibracao: 'proximaCalibracao', proximamanutencao: 'proximaCalibracao',
};
const chaveCol = (s) => String(s).replace(/\([^)]*\)/g, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, '');
const numeroBR = (s) => { if (typeof s === 'number') return s; const t = String(s ?? '').replace(/[R$\s]/g, ''); if (t === '') return null; const n = Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t); return Number.isFinite(n) ? n : NaN; };
const simNao = (s) => /^(s|sim|x|true|verdadeiro|1|yes)$/i.test(String(s ?? '').trim());
/** Data da planilha → AAAA-MM-DD. Aceita data do Excel, "dd/mm/aaaa" e "aaaa-mm-dd". Vazio = ''. Inválida = null. */
function dataPlanilha(v) {
  if (v === undefined || v === null || v === '') return '';
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    const p = (n) => String(n).padStart(2, '0');
    return `${v.getFullYear()}-${p(v.getMonth() + 1)}-${p(v.getDate())}`;
  }
  const t = String(v).trim();
  let a, me, d;
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) [a, me, d] = [+m[1], +m[2], +m[3]];
  else if ((m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/))) [a, me, d] = [+m[3], +m[2], +m[1]];
  else return null;
  // confere se a data existe de verdade (31/02 não existe)
  const dt = new Date(a, me - 1, d, 12);
  if (dt.getFullYear() !== a || dt.getMonth() !== me - 1 || dt.getDate() !== d) return null;
  return `${a}-${String(me).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/**
 * Converte as linhas de uma planilha (1ª linha = cabeçalho) em itens prontos para salvar.
 * As células podem ser texto, número ou data (quando vêm direto do .xlsx).
 * Linhas com problema vêm em `erros` com o número da linha da planilha, para o professor corrigir.
 */
export function itensDaPlanilha(linhas, existentes = []) {
  if (!linhas.length) return { itens: [], erros: ['A planilha está vazia.'] };
  const mapa = linhas[0].map((c) => COLUNAS_IMPORT[chaveCol(c)] || null);
  if (!mapa.includes('nome')) return { itens: [], erros: ['Falta a coluna "Nome" no cabeçalho (1ª linha).'] };
  if (!mapa.includes('qtd')) return { itens: [], erros: ['Falta a coluna "Quantidade" no cabeçalho (1ª linha).'] };
  const jaTem = new Set(existentes.map((i) => chaveCol(i.nome)));
  const texto = (v) => String(v ?? '').trim();
  const itens = []; const erros = [];
  linhas.slice(1).forEach((l, k) => {
    const n = k + 2; // número da linha como aparece no Excel
    if (l.every((c) => texto(c) === '')) return; // linha vazia
    const o = {};
    mapa.forEach((campo, j) => { if (campo) o[campo] = l[j] ?? ''; });
    const item = {
      nome: texto(o.nome), categoria: texto(o.categoria) || 'Sem categoria',
      local: texto(o.local), unidade: texto(o.unidade) || 'un',
      especificacoes: texto(o.especificacoes), patrimonio: texto(o.patrimonio),
      consumivel: simNao(o.consumivel), temFoto: false,
    };
    const qtd = numeroBR(o.qtd); const minimo = numeroBR(o.minimo); const preco = numeroBR(o.precoUnit);
    const calib = dataPlanilha(o.proximaCalibracao);
    if (!item.nome) { erros.push(`Linha ${n}: sem nome.`); return; }
    if (qtd === null || !Number.isInteger(qtd) || qtd < 0) { erros.push(`Linha ${n} (${item.nome}): quantidade inválida (use um número inteiro, ex.: 8).`); return; }
    if (minimo !== null && (!Number.isInteger(minimo) || minimo < 0)) { erros.push(`Linha ${n} (${item.nome}): mínimo inválido.`); return; }
    if (Number.isNaN(preco)) { erros.push(`Linha ${n} (${item.nome}): preço inválido (ex.: 120,00).`); return; }
    if (calib === null) { erros.push(`Linha ${n} (${item.nome}): data de calibração inválida (use dd/mm/aaaa).`); return; }
    if (jaTem.has(chaveCol(item.nome))) { erros.push(`Linha ${n} (${item.nome}): já existe um item com esse nome.`); return; }
    jaTem.add(chaveCol(item.nome));
    itens.push({ ...item, qtd, minimo: minimo ?? 0, precoUnit: preco, proximaCalibracao: calib });
  });
  return { itens, erros };
}
