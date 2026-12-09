import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  validarMovimento, novaQuantidade, demandaPorItem, estatisticasItem,
  sugerirMinimo, relatorioReposicao, viabilidadeExperimento,
  materialEmUso, aulasComFalta, listaSeparacao, textoPedidoCompra, proximasAulas,
} from '../js/core/stock.js';
import { paraCSV } from '../js/core/csv.js';
import { diasAtrasISO } from '../js/core/dates.js';
import { createLocalStore } from '../js/data/local-store.js';

const agora = new Date(2026, 11, 9, 15).getTime();
const d = (n) => diasAtrasISO(n, new Date(agora));
const item = (id, qtd, minimo, extra = {}) => ({ id, nome: id, qtd, minimo, ...extra });

test('validarMovimento barra retirada maior que o estoque e campos vazios', () => {
  const mm = item('mm', 2, 1);
  assert.deepEqual(validarMovimento({ tipo: 'retirada', qtd: 1, professor: 'Ana', data: d(0) }, mm), []);
  const erros = validarMovimento({ tipo: 'retirada', qtd: 5, professor: '', data: 'x' }, mm);
  assert.equal(erros.length, 3);
  assert.match(erros.join(' '), /Falta/);
  assert.ok(validarMovimento({ tipo: 'falta', qtd: 5, professor: 'Ana', data: d(0) }, mm).length === 0, 'falta não depende do estoque');
});

test('novaQuantidade por tipo', () => {
  assert.equal(novaQuantidade(10, 'retirada', 3), 7);
  assert.equal(novaQuantidade(10, 'devolucao', 3), 13);
  assert.equal(novaQuantidade(10, 'falta', 3), 10);
  assert.equal(novaQuantidade(10, 'entrada', 5), 15);
  assert.equal(novaQuantidade(10, 'ajuste', 4), 4);
});

test('demandaPorItem usa o maior pedido entre experimentos ativos', () => {
  const exps = [
    { id: 'a', nome: 'A', bancadas: 4, materiais: [{ itemId: 'mm', qtdPorBancada: 2 }] },
    { id: 'b', nome: 'B', bancadas: 3, materiais: [{ itemId: 'mm', qtdPorBancada: 1 }] },
    { id: 'c', nome: 'C', bancadas: 10, ativo: false, materiais: [{ itemId: 'mm', qtdPorBancada: 5 }] },
  ];
  const dem = demandaPorItem(exps).get('mm');
  assert.equal(dem.qtd, 8);
  assert.equal(dem.experimentos.length, 2);
});

test('estatisticasItem: faltas em 30 dias, consumo líquido em 90 e gasto', () => {
  const movs = [
    { itemId: 'r', tipo: 'falta', qtd: 1, data: d(5) },
    { itemId: 'r', tipo: 'falta', qtd: 1, data: d(45) },
    { itemId: 'r', tipo: 'retirada', qtd: 30, data: d(10) },
    { itemId: 'r', tipo: 'devolucao', qtd: 6, data: d(10) },
    { itemId: 'r', tipo: 'retirada', qtd: 99, data: d(120) },
    { itemId: 'r', tipo: 'entrada', qtd: 100, precoUnit: 0.1, data: d(100) },
    { itemId: 'outro', tipo: 'falta', qtd: 1, data: d(1) },
  ];
  const st = estatisticasItem('r', movs, agora);
  assert.equal(st.faltas30, 1);
  assert.equal(st.consumo90, 24);
  assert.equal(st.consumoMensal, 8);
  assert.ok(Math.abs(st.gasto365 - 10) < 1e-9);
  assert.equal(st.ultimoPreco, 0.1);
});

test('sugerirMinimo', () => {
  assert.equal(sugerirMinimo({ demandaExp: 8 }), 10);
  assert.equal(sugerirMinimo({ demandaExp: 0, consumoMensal: 0 }), 0);
  assert.equal(sugerirMinimo({ demandaExp: 4, consumoMensal: 10, prazoCompraMeses: 1, folga: 0 }), 14);
});

test('relatorioReposicao prioriza experimento inviável e faltas repetidas', () => {
  const itens = [
    item('nucleo', 3, 4, { precoUnit: 100 }),   // experimento precisa 4 -> alta
    item('cabo', 50, 40, { precoUnit: 10 }),     // 2 faltas recentes -> alta, mesmo acima do mínimo
    item('lampada', 5, 8, { precoUnit: 9 }),     // abaixo do mínimo -> média
    item('ima', 10, 6),                          // ok
  ];
  const exps = [{ id: 't', nome: 'Transformador', bancadas: 4, materiais: [{ itemId: 'nucleo', qtdPorBancada: 1 }] }];
  const movs = [
    { itemId: 'cabo', tipo: 'falta', qtd: 4, data: d(2) },
    { itemId: 'cabo', tipo: 'falta', qtd: 2, data: d(20) },
  ];
  const rel = relatorioReposicao(itens, exps, movs, agora);
  const por = Object.fromEntries(rel.map((l) => [l.item.id, l]));
  assert.equal(por.nucleo.prioridade, 'alta');
  assert.equal(por.nucleo.sugestao, 1);
  assert.equal(por.nucleo.custoEstimado, 100);
  assert.equal(por.cabo.prioridade, 'alta');
  assert.equal(por.lampada.prioridade, 'media');
  assert.equal(por.lampada.sugestao, 3);
  assert.equal(por.ima.prioridade, 'ok');
  assert.deepEqual(rel.map((l) => l.prioridade), ['alta', 'alta', 'media', 'ok']);
});

test('viabilidadeExperimento calcula bancadas possíveis', () => {
  const porId = new Map([['a', item('a', 7, 0)], ['b', item('b', 3, 0)]]);
  const v = viabilidadeExperimento({ bancadas: 4, materiais: [{ itemId: 'a', qtdPorBancada: 2 }, { itemId: 'b', qtdPorBancada: 1 }] }, porId);
  assert.equal(v.viavel, false);
  assert.equal(v.bancadasPossiveis, 3);
  assert.equal(v.faltando.length, 2);
  assert.equal(viabilidadeExperimento({ materiais: [] }, porId).viavel, false);
});

test('paraCSV escapa ; e aspas', () => {
  const csv = paraCSV([{ a: 'x;y', b: 'diz "oi"' }], [{ titulo: 'A', valor: (l) => l.a }, { titulo: 'B', valor: (l) => l.b }], { bom: false });
  assert.equal(csv, 'A;B\r\n"x;y";"diz ""oi"""');
});

test('local-store: registrar movimento altera a quantidade e recusa estoque negativo', async () => {
  const mem = new Map();
  const store = createLocalStore({ getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) });
  const antes = await store.obterItem('multimetro');
  await store.registrarMovimento({ itemId: 'multimetro', tipo: 'retirada', qtd: 2, professor: 'Ana', data: d(0) });
  assert.equal((await store.obterItem('multimetro')).qtd, antes.qtd - 2);
  await assert.rejects(store.registrarMovimento({ itemId: 'fusivel1a', tipo: 'retirada', qtd: 1, professor: 'Ana', data: d(0) }));
  await store.registrarMovimento({ itemId: 'fusivel1a', tipo: 'entrada', qtd: 10, precoUnit: 0.9, professor: 'Compra', data: d(0) });
  const f = await store.obterItem('fusivel1a');
  assert.equal(f.qtd, 10);
  assert.equal(f.precoUnit, 0.9);
});

test('avaria tira do estoque e entra no consumo', () => {
  assert.equal(novaQuantidade(5, 'avaria', 2), 3);
  const st = estatisticasItem('m', [{ itemId: 'm', tipo: 'avaria', qtd: 1, data: d(10) }], agora);
  assert.equal(st.avarias90, 1);
  assert.equal(st.consumo90, 1);
  assert.equal(validarMovimento({ tipo: 'avaria', qtd: 3, professor: 'Ana', data: d(0) }, item('m', 2, 0)).length, 1);
});

test('materialEmUso: só não consumíveis retirados e não devolvidos, por professor', () => {
  const itens = [item('mm', 5, 0, { consumivel: false }), item('res', 50, 0, { consumivel: true })];
  const movs = [
    { itemId: 'mm', tipo: 'retirada', qtd: 2, professor: 'Ana', data: d(5) },
    { itemId: 'mm', tipo: 'devolucao', qtd: 1, professor: 'Ana', data: d(4) },
    { itemId: 'mm', tipo: 'retirada', qtd: 1, professor: 'Carlos', data: d(1) },
    { itemId: 'mm', tipo: 'devolucao', qtd: 1, professor: 'Carlos', data: d(1) },
    { itemId: 'res', tipo: 'retirada', qtd: 10, professor: 'Ana', data: d(1) },
  ];
  const uso = materialEmUso(itens, movs, agora);
  assert.equal(uso.length, 1);
  assert.equal(uso[0].professor, 'Ana');
  assert.equal(uso[0].qtd, 1);
  assert.equal(uso[0].dias, 5);
});

test('aulas: próximas, em risco e lista de separação', () => {
  const itens = [item('nucleo', 3, 0, { local: 'Armário B' }), item('mm', 10, 0, { local: 'Armário A' })];
  const exps = [{ id: 't', nome: 'Transformador', bancadas: 4, materiais: [{ itemId: 'nucleo', qtdPorBancada: 1 }, { itemId: 'mm', qtdPorBancada: 2 }] }];
  const aulas = [
    { id: 'a1', data: d(-3), experimentoId: 't', bancadas: 4 },
    { id: 'a2', data: d(-5), experimentoId: 't', bancadas: 3 },
    { id: 'a0', data: d(2), experimentoId: 't', bancadas: 4 },
    { id: 'a9', data: d(-40), experimentoId: 't', bancadas: 4 },
  ];
  assert.deepEqual(proximasAulas(aulas, agora, 30).map((a) => a.id), ['a1', 'a2']);
  const risco = aulasComFalta(aulas, exps, itens, agora, 14);
  assert.deepEqual(risco.map((a) => a.id), ['a1']); // 3 bancadas cabem; 4 não
  const rel = relatorioReposicao(itens, exps, [], agora, aulas);
  assert.match(rel.find((l) => l.item.id === 'nucleo').motivos.join(' '), /Aula de/);
  const sep = listaSeparacao(exps[0], 4, new Map(itens.map((i) => [i.id, i])));
  assert.deepEqual(sep.map((l) => [l.nome, l.total, l.ok]), [['mm', 8, true], ['nucleo', 4, false]]);
});

test('textoPedidoCompra agrupa por urgência e soma o total', () => {
  const linhas = [
    { prioridade: 'alta', sugestao: 2, custoEstimado: 20, motivos: ['Zerado'], item: { nome: 'Fusível', unidade: 'un', especificacoes: '' } },
    { prioridade: 'media', sugestao: 1, custoEstimado: 5, motivos: ['Abaixo do mínimo'], item: { nome: 'Cabo', unidade: 'un', especificacoes: '1 m' } },
    { prioridade: 'ok', sugestao: 0, custoEstimado: 0, motivos: [], item: { nome: 'Ímã' } },
  ];
  const t = textoPedidoCompra(linhas, { data: '09/12/2026' });
  assert.match(t, /Urgente\n- 2 un — Fusível/);
  assert.match(t, /Necessário\n- 1 un — Cabo \(1 m\)/);
  assert.doesNotMatch(t, /Ímã/);
  assert.match(t, /Total estimado: R\$ 25\.00/);
});

test('local-store v3: aluno não edita; professor entra e sai; lista de professores', async () => {
  const mem = new Map(); const ses = new Map();
  const st = (m) => ({ getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) });
  const store = createLocalStore(st(mem), st(ses));
  assert.equal(store.podeEditar(), false);
  await store.entrarAdmin();
  assert.equal(store.podeEditar(), true);
  assert.equal(createLocalStore(st(mem), st(ses)).podeEditar(), true, 'continua logado na mesma sessão');
  await store.sair();
  assert.equal(store.podeEditar(), false);
  const antes = (await store.listarProfessores()).length;
  await store.salvarProfessor({ nome: 'Prof. Novo' });
  assert.equal((await store.listarProfessores()).length, antes + 1);
});

test('local-store: migração de dados da versão 1 (sem aulas e sem professores)', async () => {
  const mem = new Map([['labestoque:v1', JSON.stringify({ itens: [], experimentos: [], movimentos: [], fotos: {} })]]);
  const store = createLocalStore({ getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) });
  assert.ok((await store.listarAulas()).length > 0);
  assert.ok((await store.listarProfessores()).length > 0);
});

import { periodos, indicadores, ocorrenciasPorSemana, rankingProblemas, coberturaEstoque, gastoPorMes, usoPorProfessor, variacao, montarRelatorio, resumoEmTexto } from '../js/core/relatorio.js';

test('relatório: períodos e indicadores comparam com o período anterior', () => {
  const p = periodos(30, agora);
  assert.equal(p.fim, d(0)); assert.equal(p.inicio, d(29)); assert.equal(p.fimAnt, d(30)); assert.equal(p.inicioAnt, d(59));
  const movs = [
    { tipo: 'falta', qtd: 1, data: d(2) }, { tipo: 'falta', qtd: 1, data: d(40) }, { tipo: 'falta', qtd: 1, data: d(45) },
    { tipo: 'retirada', qtd: 5, data: d(3) }, { tipo: 'entrada', qtd: 10, precoUnit: 2, data: d(1) },
  ];
  const ind = indicadores(movs, p);
  assert.deepEqual([ind.atual.faltas, ind.anterior.faltas, ind.atual.pecasRetiradas, ind.atual.gasto], [1, 2, 5, 20]);
  assert.equal(variacao(1, 2).texto, '1 a menos que no período anterior');
  assert.equal(variacao(3, 3).sentido, 'igual');
});

test('relatório: séries dos gráficos', () => {
  const movs = [
    { itemId: 'a', itemNome: 'A', tipo: 'falta', qtd: 1, data: d(0), professor: 'Ana' },
    { itemId: 'a', itemNome: 'A', tipo: 'avaria', qtd: 1, data: d(8) },
    { itemId: 'b', itemNome: 'B', tipo: 'falta', qtd: 1, data: d(1) },
    { itemId: 'b', itemNome: 'B', tipo: 'retirada', qtd: 4, data: d(1), professor: 'Ana' },
    { itemId: 'b', itemNome: 'B', tipo: 'retirada', qtd: 2, data: d(1), professor: 'Carlos' },
  ];
  const sem = ocorrenciasPorSemana(movs, 14, agora);
  assert.equal(sem.length, 2);
  assert.deepEqual(sem.map((s) => [s.falta, s.avaria]), [[0, 1], [2, 0]]);
  assert.deepEqual(rankingProblemas(movs).map((r) => [r.nome, r.total]), [['A', 2], ['B', 1]]);
  assert.deepEqual(usoPorProfessor(movs), [{ nome: 'Ana', pecas: 4 }, { nome: 'Carlos', pecas: 2 }]);
  const g = gastoPorMes([{ tipo: 'entrada', qtd: 2, precoUnit: 5, data: d(0) }], 3, agora);
  assert.equal(g.length, 3); assert.equal(g[2].valor, 10); assert.equal(g[2].rotulo, 'dez/26');
  const cob = coberturaEstoque([
    { item: { id: 'x', nome: 'X', qtd: 1 }, alvo: 4, prioridade: 'alta' },
    { item: { id: 'y', nome: 'Y', qtd: 3 }, alvo: 4, prioridade: 'media' },
    { item: { id: 'z', nome: 'Z', qtd: 9 }, alvo: 4, prioridade: 'ok' },
  ]);
  assert.deepEqual(cob.map((c) => [c.nome, c.pct]), [['X', 25], ['Y', 75]]);
});

test('relatório completo com os dados de exemplo gera conclusões e resumo', async () => {
  const mem = new Map();
  const store = createLocalStore({ getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) });
  const dados = { itens: await store.listarItens(), experimentos: await store.listarExperimentos(), movimentos: await store.listarMovimentos(), aulas: await store.listarAulas() };
  const r = montarRelatorio(dados, 90);
  assert.ok(r.conclusoes.length >= 3);
  assert.ok(r.ranking[0].nome.includes('Cabo banana'));
  assert.ok(r.cobertura.length > 0);
  assert.match(resumoEmTexto(r), /Conclusões/);
  const totalGrafico = r.gastoMensal.reduce((x, m) => x + m.valor, 0);
  assert.ok(Math.abs(totalGrafico - r.ind.atual.gasto) < 1e-9, 'gráfico de gasto bate com o cartão');
});

import { lerCSV } from '../js/core/csv.js';
import { calibracoesProximas, compararContagem, itensDaPlanilha, efeitoNoEstoque } from '../js/core/stock.js';

test('lerCSV: ; ou , , aspas e linhas vazias', () => {
  assert.deepEqual(lerCSV('﻿nome;qtd\r\n"Cabo; 1 m";5\r\n\r\nÍmã;"2"\n'), [['nome', 'qtd'], ['Cabo; 1 m', '5'], ['Ímã', '2']]);
  assert.deepEqual(lerCSV('nome,qtd\n"diz ""oi""",3'), [['nome', 'qtd'], ['diz "oi"', '3']]);
});

test('itensDaPlanilha: cabeçalho flexível, números BR e erros por linha', () => {
  const linhas = lerCSV('Nome;Quantidade;Mínimo;Preço;Patrimônio\nFonte DC;4;2;R$ 1.250,50;IF-0001\n;3;1;;\nBússola;x;1;;\nMultímetro;2;1;;');
  const r = itensDaPlanilha(linhas, [{ nome: 'multimetro' }]);
  assert.equal(r.itens.length, 1);
  assert.deepEqual([r.itens[0].nome, r.itens[0].qtd, r.itens[0].minimo, r.itens[0].precoUnit, r.itens[0].patrimonio], ['Fonte DC', 4, 2, 1250.5, 'IF-0001']);
  assert.equal(r.erros.length, 3);
  assert.match(r.erros.join(' '), /Linha 3: sem nome/);
  assert.match(r.erros.join(' '), /já existe/);
  assert.match(itensDaPlanilha(lerCSV('qtd\n1')).erros[0], /Nome/);
  assert.match(itensDaPlanilha(lerCSV('nome\nX')).erros[0], /Quantidade/);
});

test('calibração: vencidas primeiro, ignora datas distantes', () => {
  const itens = [
    { id: 'a', nome: 'A', proximaCalibracao: d(-20) }, { id: 'b', nome: 'B', proximaCalibracao: d(5) },
    { id: 'c', nome: 'C', proximaCalibracao: d(-90) }, { id: 'e', nome: 'E' },
  ];
  const c = calibracoesProximas(itens, agora, 30);
  assert.deepEqual(c.map((x) => [x.item.id, x.vencida]), [['b', true], ['a', false]]);
});

test('contagem: acurácia e divergências', () => {
  const itens = [item('a', 10, 0), item('b', 5, 0), item('c', 3, 0), item('d', 1, 0)];
  const r = compararContagem(itens, { a: 10, b: '4', c: 3, d: '' });
  assert.deepEqual([r.itensContados, r.divergencias, r.acuracia], [3, 1, 67]);
  assert.deepEqual(r.detalhes[0], { itemId: 'b', nome: 'b', sistema: 5, contado: 4, diferenca: -1 });
});

test('anular: efeito no estoque e desfazer no local-store', async () => {
  assert.equal(efeitoNoEstoque({ tipo: 'retirada', qtd: 3 }), -3);
  assert.equal(efeitoNoEstoque({ tipo: 'falta', qtd: 3 }), 0);
  assert.equal(efeitoNoEstoque({ tipo: 'ajuste', qtd: 4, qtdAntes: 9 }), -5);
  const mem = new Map();
  const store = createLocalStore({ getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) });
  const antes = (await store.obterItem('cabobanana')).qtd;
  const id = await store.registrarMovimento({ itemId: 'cabobanana', tipo: 'retirada', qtd: 4, professor: 'Ana', data: d(0) });
  await store.anularMovimento(id);
  assert.equal((await store.obterItem('cabobanana')).qtd, antes);
  assert.ok(!(await store.listarMovimentos()).some((m) => m.id === id));
  assert.ok((await store.listarMovimentos({ incluirAnulados: true })).find((m) => m.id === id).anulado);
  await assert.rejects(store.anularMovimento(id), /já foi anulado/);
  const aj = await store.registrarMovimento({ itemId: 'ima', tipo: 'ajuste', qtd: 3, professor: 'Inventário', data: d(0) });
  await store.anularMovimento(aj, 'Contei errado');
  assert.equal((await store.obterItem('ima')).qtd, 10);
});

test('fila offline: guarda sem internet, envia depois, separa erro de regra', async () => {
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)) };
  const { guardarNaFila, enviarFila, filaPendente, filaComErro, ehErroDeRede } = await import('../js/data/fila.js');
  assert.ok(ehErroDeRede({ code: 'unavailable', message: 'Failed to get document because the client is offline.' }));
  assert.ok(!ehErroDeRede(new Error('Estoque insuficiente (há 0).')));
  guardarNaFila({ itemId: 'a', tipo: 'retirada', qtd: 1, professor: 'Ana', data: d(0) });
  guardarNaFila({ itemId: 'b', tipo: 'retirada', qtd: 9, professor: 'Ana', data: d(0) });
  let online = false; const recebidos = [];
  const fake = { async registrarMovimento(m) {
    if (!online) { const e = new Error('offline'); e.code = 'unavailable'; throw e; }
    if (m.qtd > 5) throw new Error('Estoque insuficiente (há 2).');
    recebidos.push(m); return 'id';
  } };
  assert.deepEqual(await enviarFila(fake), { enviados: 0, erros: 0 });
  assert.equal(filaPendente().length, 2, 'sem internet, continua na fila');
  online = true;
  assert.deepEqual(await enviarFila(fake), { enviados: 1, erros: 1 });
  assert.equal(filaPendente().length, 0);
  assert.equal(filaComErro().length, 1);
  assert.match(recebidos[0].obs, /enviado depois/);
});

test('modelo de importação: cabeçalhos com * e (opcional), consumível, calibração e valores do Excel', () => {
  const cab = ['Nome *', 'Quantidade *', 'Categoria (opcional)', 'Local / bancada (opcional)', 'Mínimo (opcional)', 'Unidade (opcional)',
    'Preço unitário (opcional)', 'Especificações (opcional)', 'Patrimônio (opcional)', 'Consumível (opcional)', 'Próxima calibração (opcional)'];
  const r = itensDaPlanilha([
    cab,
    ['Osciloscópio', 2, 'Instrumentos', 'Bancada 1', 2, '', 1800, '2 canais', 'IF-0420', 'não', new Date(2027, 2, 15, 12)],
    ['Resistor 1 kΩ', '120', '', '', '50', '', '0,10', '', '', 'sim', ''],
    ['Fonte', '3', '', '', '', '', '', '', '', '', '31/02/2027'],
    ['', '', '', '', '', '', '', '', '', '', ''],
    ['Variac', '1', '', '', '', '', '', '', '', '', '10/05/2027'],
  ]);
  assert.equal(r.erros.length, 1);
  assert.match(r.erros[0], /Linha 4 \(Fonte\): data/);
  const [o, res, v] = r.itens;
  assert.deepEqual([o.local, o.minimo, o.precoUnit, o.patrimonio, o.consumivel, o.proximaCalibracao], ['Bancada 1', 2, 1800, 'IF-0420', false, '2027-03-15']);
  assert.deepEqual([res.categoria, res.qtd, res.precoUnit, res.consumivel, res.proximaCalibracao, res.unidade], ['Sem categoria', 120, 0.1, true, '', 'un']);
  assert.equal(v.proximaCalibracao, '2027-05-10');
});
