// Dados de exemplo (fictícios) de um laboratório de Eletricidade e Magnetismo.
// Datas relativas a "hoje" para o painel sempre ter histórico recente.

import { diasAtrasISO } from '../core/dates.js';

/** Professores cadastrados de exemplo (fictícios). O aluno escolhe o nome numa lista. */
export function gerarProfessoresSeed() {
  return [
    { id: 'ana', nome: 'Profa. Ana Ribeiro', ativo: true },
    { id: 'carlos', nome: 'Prof. Carlos Mendes', ativo: true },
  ];
}

/** Aulas agendadas de exemplo (datas relativas a hoje; número negativo = futuro). */
export function gerarAulasSeed(agora = new Date()) {
  const d = (n) => diasAtrasISO(n, agora);
  return [
    { id: 'aula1', data: d(-2), experimentoId: 'transformador', bancadas: 4, professor: 'Prof. Carlos Mendes', turma: 'Física III — T01', obs: '' },
    { id: 'aula2', data: d(-5), experimentoId: 'leiohm', bancadas: 4, professor: 'Profa. Ana Ribeiro', turma: 'Física III — T02', obs: '' },
    { id: 'aula3', data: d(-9), experimentoId: 'rc', bancadas: 2, professor: 'Prof. Carlos Mendes', turma: 'Física III — T01', obs: 'Levar sondas extras' },
    { id: 'aula4', data: d(-16), experimentoId: 'faraday', bancadas: 3, professor: 'Profa. Ana Ribeiro', turma: 'Física III — T02', obs: '' },
  ];
}

export function gerarSeed(agora = new Date()) {
  const d = (n) => diasAtrasISO(n, agora);
  const it = (id, nome, categoria, local, qtd, minimo, precoUnit, especificacoes, extra = {}) =>
    ({ id, nome, categoria, local, qtd, minimo, precoUnit, especificacoes, unidade: 'un', consumivel: false, temFoto: false, ...extra });

  const itens = [
    it('multimetro', 'Multímetro digital', 'Instrumentos', 'Armário A', 8, 6, 120, 'True RMS, 600 V CAT III, mede capacitância. Pontas de prova inclusas.'),
    it('fontedc', 'Fonte DC ajustável', 'Instrumentos', 'Bancadas', 4, 4, 450, '0–30 V / 0–3 A, saída simples, display digital.'),
    it('osciloscopio', 'Osciloscópio digital', 'Instrumentos', 'Bancadas 1 e 2', 2, 2, 1800, '2 canais, 70 MHz, 1 GSa/s. Sondas x1/x10.'),
    it('variac', 'Variac (autotransformador)', 'Instrumentos', 'Armário C', 1, 1, 650, 'Entrada 127/220 V, saída 0–240 V, 2 kVA.'),
    it('protoboard', 'Protoboard 830 pontos', 'Montagem', 'Gaveta 1', 12, 10, 25, 'Com base adesiva, 2 barramentos de alimentação.'),
    it('cabobanana', 'Cabo banana–banana (par)', 'Cabos', 'Gancho lateral', 30, 40, 12, '4 mm, 1 m, vermelho + preto, até 10 A.'),
    it('cabojacare', 'Cabo jacaré–jacaré', 'Cabos', 'Gaveta 2', 18, 20, 8, '50 cm, garras isoladas.'),
    it('res100', 'Resistor 100 Ω', 'Componentes', 'Gaveteiro R', 40, 50, 0.1, '1/4 W, 5 %, filme de carbono (marrom-preto-marrom).', { consumivel: true }),
    it('res1k', 'Resistor 1 kΩ', 'Componentes', 'Gaveteiro R', 120, 50, 0.1, '1/4 W, 5 % (marrom-preto-vermelho).', { consumivel: true }),
    it('cap100u', 'Capacitor eletrolítico 100 µF', 'Componentes', 'Gaveteiro C', 15, 20, 0.6, '25 V, radial. Atenção à polaridade.', { consumivel: true }),
    it('bob600', 'Bobina 600 espiras', 'Transformador', 'Armário B', 3, 4, 210, 'Kit de transformador desmontável, fio esmaltado, bornes 4 mm.'),
    it('bob1200', 'Bobina 1200 espiras', 'Transformador', 'Armário B', 4, 4, 240, 'Kit de transformador desmontável, bornes 4 mm.'),
    it('nucleo', 'Núcleo em U com travessa I', 'Transformador', 'Armário B', 3, 4, 180, 'Chapas de aço-silício laminadas, com presilha.'),
    it('ima', 'Ímã em barra', 'Magnetismo', 'Armário D', 10, 6, 18, 'Alnico, 10 cm, polos marcados N/S.'),
    it('bussola', 'Bússola de bancada', 'Magnetismo', 'Armário D', 6, 6, 15, 'Diâmetro 5 cm.'),
    it('lampada12', 'Lâmpada 12 V com soquete', 'Componentes', 'Gaveta 3', 5, 8, 9, 'Incandescente 12 V / 5 W, soquete E10 com bornes.'),
    it('fusivel1a', 'Fusível de vidro 1 A', 'Componentes', 'Gaveta 3', 0, 10, 0.8, '5×20 mm, ação rápida.', { consumivel: true }),
  ];

  const experimentos = [
    {
      id: 'transformador', nome: 'Teste de transformador', bancadas: 4, ativo: true,
      descricao: '1. Montar primário (600 esp.) e secundário (1200 esp.) no núcleo.\n2. Alimentar o primário pelo variac em baixa tensão.\n3. Medir V1 e V2 e comparar com N2/N1.\n4. Repetir sem a travessa I e discutir o fluxo disperso.',
      materiais: [
        { itemId: 'bob600', qtdPorBancada: 1 }, { itemId: 'bob1200', qtdPorBancada: 1 },
        { itemId: 'nucleo', qtdPorBancada: 1 }, { itemId: 'multimetro', qtdPorBancada: 2 },
        { itemId: 'cabobanana', qtdPorBancada: 4 },
      ],
    },
    {
      id: 'leiohm', nome: 'Lei de Ohm e associação de resistores', bancadas: 4, ativo: true,
      descricao: '1. Montar série e paralelo na protoboard.\n2. Variar a tensão da fonte e medir corrente.\n3. Traçar V × I e obter R pelo coeficiente angular.',
      materiais: [
        { itemId: 'fontedc', qtdPorBancada: 1 }, { itemId: 'multimetro', qtdPorBancada: 2 },
        { itemId: 'res100', qtdPorBancada: 3 }, { itemId: 'res1k', qtdPorBancada: 3 },
        { itemId: 'protoboard', qtdPorBancada: 1 }, { itemId: 'cabojacare', qtdPorBancada: 4 },
      ],
    },
    {
      id: 'rc', nome: 'Carga e descarga de capacitor (RC)', bancadas: 2, ativo: true,
      descricao: '1. Montar RC com 1 kΩ e 100 µF.\n2. Observar a curva no osciloscópio.\n3. Medir a constante de tempo τ = RC.',
      materiais: [
        { itemId: 'osciloscopio', qtdPorBancada: 1 }, { itemId: 'fontedc', qtdPorBancada: 1 },
        { itemId: 'cap100u', qtdPorBancada: 2 }, { itemId: 'res1k', qtdPorBancada: 2 },
        { itemId: 'protoboard', qtdPorBancada: 1 }, { itemId: 'cabobanana', qtdPorBancada: 4 },
      ],
    },
    {
      id: 'faraday', nome: 'Indução eletromagnética (Faraday)', bancadas: 3, ativo: true,
      descricao: '1. Ligar a bobina de 1200 esp. ao multímetro em mV.\n2. Mover o ímã dentro da bobina variando a velocidade.\n3. Relacionar a fem induzida com a variação do fluxo.',
      materiais: [
        { itemId: 'ima', qtdPorBancada: 1 }, { itemId: 'bob1200', qtdPorBancada: 1 },
        { itemId: 'multimetro', qtdPorBancada: 1 }, { itemId: 'bussola', qtdPorBancada: 2 },
      ],
    },
  ];

  const ana = 'Profa. Ana Ribeiro', carlos = 'Prof. Carlos Mendes';
  const mv = (n, itemId, tipo, qtd, professor, extra = {}) => ({
    id: `seed${n}`, itemId, tipo, qtd, professor, data: d(extra.dias ?? 0), obs: extra.obs || '',
    precoUnit: extra.precoUnit, temFoto: false, criadoEm: Date.now() - (extra.dias ?? 0) * 864e5,
    itemNome: itens.find((i) => i.id === itemId).nome,
  });
  const movimentos = [
    mv(1, 'cabobanana', 'falta', 6, carlos, { dias: 3, obs: 'Faltaram cabos na bancada 4 (transformador).' }),
    mv(2, 'cabobanana', 'falta', 4, ana, { dias: 17, obs: 'Dois pares com ponta quebrada.' }),
    mv(3, 'fusivel1a', 'falta', 2, carlos, { dias: 8, obs: 'Fusíveis queimados no teste do variac.' }),
    mv(4, 'res100', 'retirada', 20, ana, { dias: 40 }),
    mv(5, 'res100', 'devolucao', 6, ana, { dias: 40 }),
    mv(6, 'res100', 'retirada', 18, ana, { dias: 12 }),
    mv(7, 'res100', 'devolucao', 4, ana, { dias: 12 }),
    mv(8, 'cap100u', 'retirada', 8, carlos, { dias: 25, obs: 'Dois invertidos na montagem.' }),
    mv(9, 'cap100u', 'devolucao', 4, carlos, { dias: 25 }),
    mv(10, 'multimetro', 'retirada', 8, carlos, { dias: 3 }),
    mv(11, 'multimetro', 'devolucao', 8, carlos, { dias: 3 }),
    mv(12, 'cabobanana', 'entrada', 10, 'Compra', { dias: 150, precoUnit: 11.5 }),
    mv(13, 'res100', 'entrada', 100, 'Compra', { dias: 200, precoUnit: 0.08 }),
    mv(14, 'lampada12', 'falta', 1, ana, { dias: 50, obs: 'Lâmpada queimada.' }),
    mv(18, 'res1k', 'entrada', 100, 'Compra', { dias: 75, precoUnit: 0.1 }),
    mv(19, 'multimetro', 'entrada', 2, 'Compra', { dias: 45, precoUnit: 120 }),
    mv(20, 'cabojacare', 'entrada', 10, 'Compra', { dias: 18, precoUnit: 8 }),
    mv(15, 'multimetro', 'avaria', 1, carlos, { dias: 20, obs: 'Fusível interno queimado na escala de 10 A.' }),
    mv(16, 'bussola', 'retirada', 2, ana, { dias: 6 }),
    mv(17, 'osciloscopio', 'retirada', 1, carlos, { dias: 2, obs: 'Levado para a sala 204.' }),
  ];

  // Uma contagem de inventário de exemplo, há 35 dias.
  const contagens = [{ id: 'cont1', data: d(35), itensContados: 17, divergencias: 2, acuracia: 88, responsavel: carlos,
    detalhes: [{ itemId: 'cabojacare', nome: 'Cabo jacaré–jacaré', sistema: 20, contado: 18 }, { itemId: 'res100', nome: 'Resistor 100 Ω', sistema: 50, contado: 46 }] }];
  return { itens, experimentos, movimentos, aulas: gerarAulasSeed(agora), professores: gerarProfessoresSeed(), contagens, fotos: {} };
}
