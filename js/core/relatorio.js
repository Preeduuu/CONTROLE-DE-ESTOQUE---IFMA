// Cálculos do RELATÓRIO (v4). Funções puras, testadas em tests/stock.test.js.
// Toda frase e todo gráfico do relatório saem daqui, a partir dos registros — nada é estimado "no olho".

import { isoLocal, fmtData } from './dates.js';
import { relatorioReposicao, materialEmUso, aulasComFalta, calibracoesProximas } from './stock.js';

const DIA = 864e5;

/** Movimentos dentro de [inicio, fim] (datas ISO). */
export const noPeriodo = (movs, inicio, fim) => movs.filter((m) => m.data >= inicio && m.data <= fim);

/** Período atual e o anterior, do mesmo tamanho, para comparar. */
export function periodos(dias, agora = Date.now()) {
  const fim = isoLocal(new Date(agora));
  const inicio = isoLocal(new Date(agora - (dias - 1) * DIA));
  const fimAnt = isoLocal(new Date(agora - dias * DIA));
  const inicioAnt = isoLocal(new Date(agora - (2 * dias - 1) * DIA));
  return { inicio, fim, inicioAnt, fimAnt };
}

/** Números-chave do período (e do anterior, para mostrar a variação). */
export function indicadores(movs, p) {
  const conta = (lista) => ({
    registros: lista.length,
    pecasRetiradas: lista.filter((m) => m.tipo === 'retirada').reduce((s, m) => s + m.qtd, 0),
    faltas: lista.filter((m) => m.tipo === 'falta').length,
    avarias: lista.filter((m) => m.tipo === 'avaria').length,
    gasto: lista.filter((m) => m.tipo === 'entrada').reduce((s, m) => s + (m.precoUnit || 0) * m.qtd, 0),
  });
  return { atual: conta(noPeriodo(movs, p.inicio, p.fim)), anterior: conta(noPeriodo(movs, p.inicioAnt, p.fimAnt)) };
}

/** Faltas e avarias por semana (blocos de 7 dias terminando hoje). */
export function ocorrenciasPorSemana(movs, dias, agora = Date.now()) {
  const semanas = Math.ceil(dias / 7);
  const baldes = Array.from({ length: semanas }, (_, i) => {
    const ini = agora - (semanas - i) * 7 * DIA + DIA;
    return { inicio: isoLocal(new Date(ini)), fim: isoLocal(new Date(ini + 6 * DIA)), falta: 0, avaria: 0 };
  });
  for (const m of movs) {
    if (m.tipo !== 'falta' && m.tipo !== 'avaria') continue;
    const b = baldes.find((x) => m.data >= x.inicio && m.data <= x.fim);
    if (b) b[m.tipo] += 1;
  }
  return baldes.map((b) => ({ ...b, rotulo: fmtData(b.inicio).slice(0, 5) }));
}

/** Ranking de itens com mais ocorrências (faltas + avarias) no período. */
export function rankingProblemas(movs, limite = 8) {
  const mapa = new Map();
  for (const m of movs) {
    if (m.tipo !== 'falta' && m.tipo !== 'avaria') continue;
    const r = mapa.get(m.itemId) || { itemId: m.itemId, nome: m.itemNome || m.itemId, falta: 0, avaria: 0 };
    r[m.tipo] += 1;
    mapa.set(m.itemId, r);
  }
  return [...mapa.values()].map((r) => ({ ...r, total: r.falta + r.avaria }))
    .sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome, 'pt-BR')).slice(0, limite);
}

/** Cobertura: quanto do necessário cada item tem (só os que estão abaixo de 100 %). */
export function coberturaEstoque(linhasReposicao) {
  return linhasReposicao
    .filter((l) => l.alvo > 0 && l.item.qtd < l.alvo)
    .map((l) => ({ itemId: l.item.id, nome: l.item.nome, tem: l.item.qtd, precisa: l.alvo, pct: Math.round((l.item.qtd / l.alvo) * 100), prioridade: l.prioridade }))
    .sort((a, b) => a.pct - b.pct || a.nome.localeCompare(b.nome, 'pt-BR'));
}

/** Gasto com compras (entradas) por mês do calendário, dos últimos `meses` meses. */
export function gastoPorMes(movs, meses, agora = Date.now()) {
  const hoje = new Date(agora);
  const NOMES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const lista = Array.from({ length: meses }, (_, i) => {
    const d = new Date(hoje.getFullYear(), hoje.getMonth() - (meses - 1 - i), 1);
    const chave = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    return { chave, rotulo: `${NOMES[d.getMonth()]}/${String(d.getFullYear()).slice(2)}`, valor: 0 };
  });
  for (const m of movs) {
    if (m.tipo !== 'entrada') continue;
    const l = lista.find((x) => m.data.startsWith(x.chave));
    if (l) l.valor += (m.precoUnit || 0) * m.qtd;
  }
  return lista;
}

/** Peças retiradas por professor no período. */
export function usoPorProfessor(movs) {
  const mapa = new Map();
  for (const m of movs) {
    if (m.tipo !== 'retirada' || !m.professor) continue;
    mapa.set(m.professor, (mapa.get(m.professor) || 0) + m.qtd);
  }
  return [...mapa.entries()].map(([nome, pecas]) => ({ nome, pecas })).sort((a, b) => b.pecas - a.pecas);
}

/** Variação em palavras: "3 a mais que no período anterior". */
export function variacao(atual, anterior, { unidade = '', moeda = null } = {}) {
  const d = atual - anterior;
  const fmt = (v) => (moeda ? moeda(Math.abs(v)) : `${Math.abs(v)}${unidade}`);
  if (d === 0) return { sentido: 'igual', texto: 'igual ao período anterior' };
  return { sentido: d > 0 ? 'subiu' : 'caiu', texto: `${fmt(d)} ${d > 0 ? 'a mais' : 'a menos'} que no período anterior` };
}

/**
 * Monta o relatório inteiro: indicadores, séries dos gráficos, conclusões e recomendações.
 * `dias` = tamanho do período (30, 90, 180...).
 */
export function montarRelatorio({ itens, experimentos, movimentos: todos, aulas, contagens = [] }, dias, agora = Date.now(), moeda = (v) => `R$ ${v.toFixed(2)}`) {
  const movimentos = todos.filter((m) => !m.anulado);
  const p = periodos(dias, agora);
  const doPeriodo = noPeriodo(movimentos, p.inicio, p.fim);
  const ind = indicadores(movimentos, p);
  const rel = relatorioReposicao(itens, experimentos, movimentos, agora, aulas);
  const comprar = rel.filter((l) => l.sugestao > 0);
  const custo = comprar.reduce((s, l) => s + l.custoEstimado, 0);
  const ranking = rankingProblemas(doPeriodo);
  const cobertura = coberturaEstoque(rel);
  const emUso = materialEmUso(itens, movimentos, agora);
  const atrasados = emUso.filter((g) => g.dias >= 7);
  const risco = aulasComFalta(aulas, experimentos, itens, agora, 21);
  const semanas = ocorrenciasPorSemana(movimentos, dias, agora);
  // Meses do calendário que o período toca (ex.: 11/09 a 09/12 = set, out, nov, dez).
  const [ai, mi] = p.inicio.split('-').map(Number);
  const [af, mf] = p.fim.split('-').map(Number);
  const meses = (af - ai) * 12 + (mf - mi) + 1;

  // Conclusões em linguagem simples, cada uma apoiada num número.
  const conclusoes = [];
  const vf = variacao(ind.atual.faltas, ind.anterior.faltas);
  conclusoes.push({
    nivel: ind.atual.faltas > ind.anterior.faltas ? 'alta' : 'ok',
    texto: ind.atual.faltas
      ? `Faltou material ${ind.atual.faltas} ${ind.atual.faltas === 1 ? 'vez' : 'vezes'} em aula: ${vf.texto}.`
      : 'Nenhuma falta de material em aula no período.',
  });
  if (ranking.length) {
    const r = ranking[0];
    conclusoes.push({ nivel: r.total >= 2 ? 'alta' : 'media', texto: `O item com mais problemas foi ${r.nome}: ${r.falta} ${r.falta === 1 ? 'falta' : 'faltas'} e ${r.avaria} ${r.avaria === 1 ? 'avaria' : 'avarias'}.` });
  }
  if (risco.length) {
    conclusoes.push({ nivel: 'alta', texto: `${risco.length === 1 ? 'Uma aula' : `${risco.length} aulas`} das próximas 3 semanas não ${risco.length === 1 ? 'fecha' : 'fecham'} com o estoque: ${risco.map((a) => `${a.nome} (${a.dataBR})`).join(', ')}.` });
  }
  conclusoes.push({
    nivel: comprar.some((l) => l.prioridade === 'alta') ? 'alta' : comprar.length ? 'media' : 'ok',
    texto: comprar.length ? `${comprar.length} itens estão abaixo do necessário. Repor tudo custa cerca de ${moeda(custo)}.` : 'Todos os itens estão no nível necessário.',
  });
  const calib = calibracoesProximas(itens, agora, 30);
  if (calib.length) {
    const venc = calib.filter((c) => c.vencida).length;
    conclusoes.push({ nivel: venc ? 'alta' : 'media', texto: `${calib.length} ${calib.length === 1 ? 'equipamento precisa' : 'equipamentos precisam'} de calibração ou manutenção em até 30 dias${venc ? ` (${venc} já ${venc === 1 ? 'vencido' : 'vencidos'})` : ''}: ${calib.map((c) => c.item.nome).join(', ')}.` });
  }
  const ultimaContagem = contagens[0] || null;
  if (ultimaContagem) {
    conclusoes.push({ nivel: ultimaContagem.acuracia >= 90 ? 'ok' : 'media', texto: `Na última contagem do armário (${fmtData(ultimaContagem.data)}), ${ultimaContagem.acuracia}% dos itens batiam com o sistema.` });
  }
  if (atrasados.length) {
    conclusoes.push({ nivel: 'media', texto: `${atrasados.reduce((s, g) => s + g.qtd, 0)} peças estão fora do armário há mais de uma semana (${atrasados.map((g) => g.nome).join(', ')}).` });
  }

  // Recomendações acionáveis (regras fixas).
  const recomendacoes = [];
  for (const l of rel.filter((x) => x.minimoSugerido > Math.ceil((x.item.minimo || 0) * 1.2)).slice(0, 4)) {
    recomendacoes.push(`Subir o mínimo de ${l.item.nome} de ${l.item.minimo || 0} para ${l.minimoSugerido} (cobre a aula mais exigente e o consumo do mês, com 20 % de folga).`);
  }
  for (const r of ranking.filter((x) => x.avaria >= 2).slice(0, 2)) {
    recomendacoes.push(`${r.nome} quebrou ${r.avaria} vezes: revisar o uso na bancada ou o modelo comprado.`);
  }
  for (const r of ranking.filter((x) => x.falta >= 2).slice(0, 2)) {
    recomendacoes.push(`${r.nome} faltou ${r.falta} vezes: conferir se o roteiro pede a quantidade certa por bancada.`);
  }
  if (atrasados.length) recomendacoes.push('Cobrar a devolução do material que está fora há mais de uma semana.');
  if (!ultimaContagem || (agora - new Date(ultimaContagem.data).getTime()) / 864e5 > 45) {
    recomendacoes.push('Fazer uma contagem do armário: a última foi há mais de 45 dias (ou nunca foi feita). Ela mostra se os alunos estão registrando tudo.');
  } else if (ultimaContagem.acuracia < 90) {
    recomendacoes.push(`A última contagem bateu só ${ultimaContagem.acuracia}% com o sistema: reforçar com as turmas que toda retirada precisa ser registrada.`);
  }

  return {
    periodo: p, dias, ind, rel, comprar, custo, ranking, cobertura, emUso, risco, semanas,
    // só compras DENTRO do período, para o total do gráfico bater com o número do cartão
    gastoMensal: gastoPorMes(doPeriodo, meses, agora), usoProfessor: usoPorProfessor(doPeriodo),
    calibracoes: calib, ultimaContagem,
    conclusoes, recomendacoes,
  };
}

/** Resumo em texto puro (para colar em e-mail / ata). */
export function resumoEmTexto(r, moeda = (v) => `R$ ${v.toFixed(2)}`) {
  const linhas = [
    `Relatório do Laboratório de Eletricidade e Magnetismo`,
    `Período: ${fmtData(r.periodo.inicio)} a ${fmtData(r.periodo.fim)} (${r.dias} dias)`,
    '',
    'Conclusões',
    ...r.conclusoes.map((c) => `- ${c.texto}`),
    '',
    'Números do período',
    `- Registros: ${r.ind.atual.registros}`,
    `- Peças retiradas: ${r.ind.atual.pecasRetiradas}`,
    `- Faltas em aula: ${r.ind.atual.faltas}`,
    `- Avarias: ${r.ind.atual.avarias}`,
    `- Gasto em compras: ${moeda(r.ind.atual.gasto)}`,
  ];
  if (r.recomendacoes.length) linhas.push('', 'Recomendações', ...r.recomendacoes.map((x) => `- ${x}`));
  return linhas.join('\n');
}

