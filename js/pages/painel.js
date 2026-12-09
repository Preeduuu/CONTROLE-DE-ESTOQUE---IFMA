// INÍCIO do professor (v3). Em vez de um painel cheio de números, responde uma pergunta:
// "o que eu preciso fazer agora?" — no máximo 4 frases, cada uma com um botão.
// Embaixo: primeiros passos (para quem está começando), próximas aulas e a lista de reposição recolhida.

import { $, esc, fmtMoeda, tagPrioridade, copiarTexto, baixarArquivo, thumb, carregarFotosVisiveis, escala, partesData, ROTULO_PRIORIDADE } from '../ui/dom.js';
import { relatorioReposicao, viabilidadeExperimento, materialEmUso, proximasAulas, textoPedidoCompra, calibracoesProximas } from '../core/stock.js';
import { paraCSV } from '../core/csv.js';
import { fmtData, hojeISO, diasAtrasISO } from '../core/dates.js';

const CHAVE_PASSOS = 'labestoque:esconder-passos';

export async function render(main, store, _param, { sair } = {}) {
  let dados;
  let verTodaLista = false;
  let esconderPassos = (() => { try { return localStorage.getItem(CHAVE_PASSOS) === '1'; } catch { return false; } })();

  async function carregar() {
    const [itens, experimentos, movimentos, aulas, professores, contagens] = await Promise.all([
      store.listarItens(), store.listarExperimentos(), store.listarMovimentos(), store.listarAulas(), store.listarProfessores(), store.listarContagens(),
    ]);
    const porId = new Map(itens.map((i) => [i.id, i]));
    const exps = new Map(experimentos.map((e) => [e.id, e]));
    const rel = relatorioReposicao(itens, experimentos, movimentos, Date.now(), aulas);
    const agenda = proximasAulas(aulas, Date.now(), 21).map((a) => {
      const exp = exps.get(a.experimentoId);
      return exp ? { aula: a, exp, v: viabilidadeExperimento(exp, porId, a.bancadas) } : null;
    }).filter(Boolean);
    dados = { itens, experimentos, movimentos, aulas, professores, contagens, rel, agenda, emUso: materialEmUso(itens, movimentos) };
    desenhar();
  }

  /** Monta as tarefas em linguagem simples, da mais urgente para a menos urgente. */
  function tarefas() {
    const { rel, agenda, emUso, movimentos } = dados;
    const lista = [];
    for (const { aula, exp, v } of agenda.filter((x) => !x.v.viavel).slice(0, 2)) {
      const p = partesData(aula.data);
      lista.push({
        nivel: 'alta',
        texto: `A aula de <b>${esc(exp.nome)}</b> (${p.semana}, ${fmtData(aula.data).slice(0, 5)}) não fecha com o estoque.`,
        detalhe: `Faltam ${v.faltando.map((f) => `${f.falta} ${esc(f.nome)}`).join(', ')}.`,
        botao: '<a class="btn" href="#aulas">Ver aula</a>',
      });
    }
    const comprar = rel.filter((l) => l.sugestao > 0);
    if (comprar.length) {
      const urg = comprar.filter((l) => l.prioridade === 'alta').length;
      const custo = comprar.reduce((s, l) => s + l.custoEstimado, 0);
      lista.push({
        nivel: urg ? 'alta' : 'media',
        texto: `Comprar <b>${comprar.length} ${comprar.length === 1 ? 'item' : 'itens'}</b>${urg ? `, ${urg} com urgência` : ''}.`,
        detalhe: `Custo estimado: ${fmtMoeda(custo)}. O pedido sai pronto para mandar à coordenação.`,
        botao: '<button type="button" class="escuro" data-acao="pedido">Gerar pedido</button>',
      });
    }
    const calib = calibracoesProximas(dados.itens);
    if (calib.length) {
      const venc = calib.filter((c) => c.vencida);
      lista.push({
        nivel: venc.length ? 'alta' : 'media',
        texto: venc.length ? `<b>${venc.length} ${venc.length === 1 ? 'equipamento está' : 'equipamentos estão'} com a calibração vencida.</b>` : `<b>${calib.length} ${calib.length === 1 ? 'equipamento precisa' : 'equipamentos precisam'}</b> de calibração ou manutenção nos próximos 30 dias.`,
        detalhe: calib.slice(0, 3).map((c) => `${esc(c.item.nome)} (${fmtData(c.data)})`).join(', '),
        botao: '<a class="btn" href="#itens">Ver no estoque</a>',
      });
    }
    const atrasados = emUso.filter((g) => g.dias >= 3);
    if (atrasados.length) {
      const pecas = atrasados.reduce((s, g) => s + g.qtd, 0);
      lista.push({
        nivel: 'media',
        texto: `<b>${pecas} ${pecas === 1 ? 'peça saiu' : 'peças saíram'}</b> do armário há 3 dias ou mais e não voltaram.`,
        detalhe: atrasados.slice(0, 3).map((g) => `${g.qtd} ${esc(g.nome)} (${esc(g.professor)})`).join('; ') + (atrasados.length > 3 ? '…' : ''),
        botao: '<button type="button" data-acao="fora">Ver quem está com</button>',
      });
    }
    const faltas = movimentos.filter((m) => m.tipo === 'falta' && m.data >= diasAtrasISO(7)).length;
    if (faltas) {
      lista.push({
        nivel: 'media',
        texto: `${faltas === 1 ? 'Uma falta foi registrada' : `${faltas} faltas foram registradas`} pelos alunos esta semana.`,
        detalhe: 'Material que faltou em aula entra automaticamente na lista de compra.',
        botao: '<a class="btn" href="#historico">Ver registros</a>',
      });
    }
    return lista.slice(0, 4);
  }

  function passos() {
    const { itens, experimentos, aulas, professores } = dados;
    return [
      { feito: itens.length > 0, titulo: 'Cadastrar os materiais', texto: `${itens.length} cadastrados. Com foto, fica fácil o aluno reconhecer.`, link: '#itens', botao: 'Estoque' },
      { feito: experimentos.length > 0, titulo: 'Cadastrar os roteiros de experimento', texto: 'O que cada bancada usa em cada prática.', link: '#experimentos', botao: 'Roteiros' },
      { feito: professores.length > 0, titulo: 'Cadastrar os professores', texto: 'Os nomes aparecem numa lista para o aluno escolher.', link: '#professores', botao: 'Professores' },
      { feito: aulas.length > 0, titulo: 'Agendar as aulas práticas', texto: 'O sistema avisa antes se o material não fechar.', link: '#aulas', botao: 'Aulas' },
      { feito: false, titulo: 'Imprimir as etiquetas QR', texto: 'Uma na porta do lab e uma em cada gaveta ou armário.', link: '#qr', botao: 'Etiquetas' },
      { feito: dados.contagens.length > 0, titulo: 'Contar o armário uma vez por mês', texto: 'Mostra se os alunos estão registrando tudo.', link: '#contagem', botao: 'Contagem' },
    ];
  }

  function desenhar() {
    const { rel, agenda } = dados;
    const t = tarefas();
    const pendentes = rel.filter((l) => l.prioridade !== 'ok');
    const visiveis = verTodaLista ? pendentes : pendentes.slice(0, 5);

    main.innerHTML = `<div id="inicio">
      <div class="cab"><div>
        <h1>${t.length ? 'O que fazer agora' : 'Tudo em ordem'}</h1>
        <p>${t.length ? 'Em ordem de urgência. Cada item tem um botão que leva direto para resolver.' : 'Nenhuma aula em risco, nada para comprar e todo material voltou para o armário.'}</p>
      </div></div>

      ${t.length ? `<ul class="tarefas">${t.map((x) => `
        <li class="tarefa ${x.nivel}"><span class="nivel">${x.nivel === 'alta' ? 'Urgente' : 'Atenção'}</span><p>${x.texto}<small>${x.detalhe}</small></p>${x.botao}</li>`).join('')}</ul>` : ''}

      ${esconderPassos ? '' : `<section>
        <div class="sec-cab"><h2>Primeiros passos</h2><button type="button" class="link" data-acao="esconder-passos">Esconder</button></div>
        <ol class="passos">${passos().map((p) => `
          <li class="${p.feito ? 'feito' : ''}"><div><b>${p.titulo}</b><p>${p.texto}</p></div><a class="btn" href="${p.link}">${p.botao}</a></li>`).join('')}</ol>
      </section>`}

      <section>
        <div class="sec-cab"><h2>Próximas aulas</h2><a class="link" href="#aulas">Agenda</a></div>
        ${agenda.length ? `<ul class="lista">${agenda.slice(0, 3).map(({ aula, exp, v }) => {
          const p = partesData(aula.data);
          return `<li class="aula">
            <div class="dia ${aula.data === hojeISO() ? 'hoje' : ''}"><b>${p.dia}</b><span>${p.mes}</span><span>${p.semana}</span></div>
            <div><b>${esc(exp.nome)}</b><p class="muted small">${esc(aula.professor || '')}, ${v.bancadas} bancadas</p></div>
            <div>${v.viavel ? '<span class="tag">Material ok</span>' : '<span class="tag alta">Falta material</span>'}</div>
          </li>`;
        }).join('')}</ul>` : '<div class="vazio">Nenhuma aula nas próximas 3 semanas. <a href="#aulas">Agendar aula</a></div>'}
      </section>

      <section>
        <div class="sec-cab"><h2>Lista de reposição</h2>
          <div class="barra"><button type="button" data-acao="copiar">Copiar CSV</button><button type="button" data-acao="baixar">Baixar CSV</button></div></div>
        ${pendentes.length ? `<ul class="itens-lista">${visiveis.map((l) => `
          <li class="item-linha">
            ${thumb(l.item)}
            <div class="info"><b>${esc(l.item.nome)}</b> ${tagPrioridade(l.prioridade)}<p>${esc(l.motivos[0] || '')}</p></div>
            ${escala(l.item.qtd, { minimo: l.item.minimo || 0, demanda: l.demandaExp })}
            <div class="acao">${l.sugestao ? `<b>+${l.sugestao}</b><span>comprar</span>` : '<span>revisar mínimo</span>'}</div>
          </li>`).join('')}</ul>
          ${pendentes.length > 5 ? `<p style="margin-top:12px"><button type="button" data-acao="ver-lista">${verTodaLista ? 'Mostrar menos' : `Ver todos os ${pendentes.length}`}</button></p>` : ''}`
        : '<div class="vazio">Nenhum item precisa de reposição.</div>'}
      </section>

      <section>
        <h2 style="margin-bottom:12px">Atalhos</h2>
        <div class="atalhos">
          <a class="btn" href="#professores">Professores</a>
          <a class="btn" href="#qr">Etiquetas QR</a>
          <a class="btn" href="#experimentos">Roteiros</a>
          <a class="btn" href="#contagem">Contagem do armário</a>
          <button type="button" data-acao="backup">Baixar backup</button>
          <button type="button" data-acao="sair">Sair do modo professor</button>
        </div>
      </section>
    </div>`;

    carregarFotosVisiveis(main, store);
    $('#inicio', main).addEventListener('click', (e) => {
      const acao = e.target.closest('[data-acao]')?.dataset.acao;
      if (acao === 'pedido') abrirPedido();
      if (acao === 'fora') abrirForaDoArmario();
      if (acao === 'ver-lista') { verTodaLista = !verTodaLista; desenhar(); }
      if (acao === 'esconder-passos') { esconderPassos = true; try { localStorage.setItem(CHAVE_PASSOS, '1'); } catch { /* ok */ } desenhar(); }
      if (acao === 'copiar') copiarTexto(csv().replace(/^﻿/, '').replace(/;/g, '\t'), 'Copiado. Cole no Excel ou no Planilhas.');
      if (acao === 'baixar') baixarArquivo(`reposicao-${hojeISO()}.csv`, csv());
      if (acao === 'sair') sair?.();
      if (acao === 'backup') fazerBackup();
    });
  }

  const csv = () => paraCSV(dados.rel.filter((l) => l.sugestao > 0 || l.prioridade !== 'ok'), [
    { titulo: 'Prioridade', valor: (l) => ROTULO_PRIORIDADE[l.prioridade] },
    { titulo: 'Item', valor: (l) => l.item.nome },
    { titulo: 'Especificação', valor: (l) => l.item.especificacoes },
    { titulo: 'Estoque', valor: (l) => l.item.qtd },
    { titulo: 'Mínimo', valor: (l) => l.item.minimo },
    { titulo: 'Demanda experimentos', valor: (l) => l.demandaExp },
    { titulo: 'Comprar', valor: (l) => l.sugestao },
    { titulo: 'Custo estimado', valor: (l) => l.custoEstimado.toFixed(2).replace('.', ',') },
    { titulo: 'Motivos', valor: (l) => l.motivos.join(' | ') },
  ]);

  function dialogo(titulo, corpo, pe = '') {
    const dlg = document.createElement('dialog');
    dlg.innerHTML = `<div class="dlg-cab"><h2>${titulo}</h2><button type="button" class="link" data-fechar>Fechar</button></div>
      <div class="dlg-corpo">${corpo}</div>${pe ? `<div class="dlg-pe">${pe}</div>` : ''}`;
    document.body.append(dlg);
    dlg.addEventListener('close', () => dlg.remove());
    dlg.querySelector('[data-fechar]').onclick = () => dlg.close();
    dlg.showModal();
    return dlg;
  }

  function abrirPedido() {
    const texto = textoPedidoCompra(dados.rel, { data: fmtData(hojeISO()), fmtMoeda });
    const dlg = dialogo('Pedido de compra',
      `<p class="muted small">Texto pronto para colar no e-mail ou ofício. Agrupado por urgência, com o motivo de cada item.</p><pre class="pedido">${esc(texto)}</pre>`,
      '<button type="button" id="ped-baixar">Baixar .txt</button><button type="button" class="prim" id="ped-copiar">Copiar texto</button>');
    dlg.querySelector('#ped-copiar').onclick = () => copiarTexto(texto, 'Pedido copiado.');
    dlg.querySelector('#ped-baixar').onclick = () => baixarArquivo(`pedido-compra-${hojeISO()}.txt`, texto, 'text/plain;charset=utf-8');
  }

  /** Backup: um arquivo .json com tudo (menos as fotos, que deixariam o arquivo enorme). */
  async function fazerBackup() {
    const [todos, contagens] = await Promise.all([store.listarMovimentos({ desde: '2000-01-01', incluirAnulados: true }), store.listarContagens()]);
    const backup = {
      formato: 'labestoque-backup', versao: 1, geradoEm: new Date().toISOString(),
      itens: dados.itens, experimentos: dados.experimentos, aulas: dados.aulas, professores: dados.professores,
      movimentos: todos, contagens,
    };
    baixarArquivo(`backup-estoque-${hojeISO()}.json`, JSON.stringify(backup, null, 1), 'application/json');
    toast('Backup gerado. Guarde o arquivo num lugar seguro (Drive, pen drive).');
  }

  function abrirForaDoArmario() {
    dialogo('Fora do armário', `
      <p class="muted small">Material reutilizável retirado e ainda sem devolução registrada. Some daqui quando o aluno registra a devolução.</p>
      <ul class="lista">${dados.emUso.map((g) => `
        <li><div class="linha"><b>${g.qtd} × ${esc(g.nome)}</b><span class="tag ${g.dias >= 7 ? 'media' : ''}">${g.dias === 0 ? 'hoje' : `há ${g.dias} ${g.dias === 1 ? 'dia' : 'dias'}`}</span></div>
        <p class="muted small">${esc(g.professor)}, desde ${fmtData(g.desde)}</p></li>`).join('')}</ul>`);
  }

  await carregar();
  return store.observar(carregar);
}
