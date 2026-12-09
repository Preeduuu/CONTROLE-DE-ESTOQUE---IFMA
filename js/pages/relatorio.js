// RELATÓRIO do laboratório (v5): formato de RELATÓRIO TÉCNICO, como um documento de engenharia.
// Seções numeradas, Tabela N / Figura N com legenda em cima e fonte embaixo, texto que cita as figuras.
// Tudo determinístico, calculado a partir dos registros (core/relatorio.js).

import { $, esc, fmtMoeda, copiarTexto, toast, tagPrioridade, abasRelatorio } from '../ui/dom.js';
import { barrasHorizontais, colunas, legenda, tabelaDados, ligarDicas } from '../ui/graficos.js';
import { montarRelatorio, resumoEmTexto } from '../core/relatorio.js';
import { fmtData, hojeISO, diasAtrasISO } from '../core/dates.js';
import { LAB } from '../config/app-config.js';

const PERIODOS = [[30, '30 dias'], [90, '90 dias'], [180, '6 meses'], [365, '12 meses']];
const CHAVE = 'labestoque:periodo-relatorio';

export async function render(main, store) {
  const [itens, experimentos, aulas, contagens] = await Promise.all([
    store.listarItens(), store.listarExperimentos(), store.listarAulas(), store.listarContagens(),
  ]);
  let dias = (() => { try { return Number(localStorage.getItem(CHAVE)) || 90; } catch { return 90; } })();
  // Só baixa o período escolhido + o anterior (para comparar). 12 meses = ~2 anos; 90 dias = ~6 meses.
  const buscar = (d) => store.listarMovimentos({ desde: diasAtrasISO(2 * d + 7) });
  let movimentos = await buscar(dias);
  let limpezas = [];

  function desenhar() {
    limpezas.forEach((f) => f()); limpezas = [];
    const r = montarRelatorio({ itens, experimentos, movimentos, aulas, contagens }, dias, Date.now(), fmtMoeda);
    const { atual: a, anterior: ant } = r.ind;
    const fonte = `Fonte: registros do sistema de estoque, ${fmtData(r.periodo.inicio)} a ${fmtData(r.periodo.fim)}.`;
    let nFig = 0, nTab = 0;
    const fig = (titulo) => `<p class="legenda-fig">Figura ${++nFig} – ${esc(titulo)}</p>`;
    const tab = (titulo) => `<p class="legenda-fig">Tabela ${++nTab} – ${esc(titulo)}</p>`;

    // Frases que citam as figuras (o texto conduz; o gráfico comprova).
    const pico = r.semanas.reduce((m, s) => (s.falta + s.avaria > m.falta + m.avaria ? s : m), r.semanas[0]);
    const totalOc = r.semanas.reduce((s, x) => s + x.falta + x.avaria, 0);
    const piores = r.cobertura;
    const gastoTotal = r.gastoMensal.reduce((s, m) => s + m.valor, 0);

    const variacaoCel = (atualN, antN, { moeda = false, menorMelhor = false } = {}) => {
      const d = atualN - antN;
      if (d === 0) return '<td class="r">igual</td>';
      const txt = `${d > 0 ? '+' : '−'}${moeda ? fmtMoeda(Math.abs(d)) : Math.abs(d)}`;
      return `<td class="r num ${menorMelhor && d > 0 ? 'piorou' : ''}">${txt}</td>`;
    };

    main.innerHTML = `<div id="rel-raiz">
      <div class="barra nao-imprime" style="justify-content:space-between;margin-bottom:8px">
        <div class="alternar" role="group" aria-label="Período do relatório">${PERIODOS.map(([v, l]) => `<button type="button" data-dias="${v}" aria-pressed="${v === dias}">${l}</button>`).join('')}</div>
        <div class="barra"><button type="button" id="copiar-resumo">Copiar resumo</button><button type="button" id="imprimir">Imprimir ou salvar PDF</button></div>
      </div>
      ${abasRelatorio('relatorio')}

      <article class="documento">
        <header class="doc-cab">
          ${LAB.instituicao ? `<p class="inst">${esc(LAB.instituicao)}</p>` : ''}
          <p class="inst">${esc(LAB.laboratorio)}</p>
          <h1>Relatório de controle de estoque</h1>
          <dl>
            <dt>Período</dt><dd>${fmtData(r.periodo.inicio)} a ${fmtData(r.periodo.fim)} (${dias} dias)</dd>
            <dt>Comparação</dt><dd>${fmtData(r.periodo.inicioAnt)} a ${fmtData(r.periodo.fimAnt)}</dd>
            ${LAB.responsavel ? `<dt>Responsável</dt><dd>${esc(LAB.responsavel)}</dd>` : ''}
            <dt>Emitido em</dt><dd>${fmtData(hojeISO())}</dd>
          </dl>
        </header>

        <h2><span class="n">1</span> Síntese</h2>
        <ol class="numerada">${r.conclusoes.map((c) => `<li class="${c.nivel}">${esc(c.texto)}</li>`).join('')}</ol>

        <h2><span class="n">2</span> Indicadores do período</h2>
        <p class="corpo">A Tabela 1 compara o período com os ${dias} dias anteriores. Em faltas e avarias, aumento aparece em vermelho.</p>
        ${tab('Indicadores do período')}
        <div class="tabela-wrap"><table>
          <thead><tr><th>Indicador</th><th class="r">Período</th><th class="r">Anterior</th><th class="r">Variação</th></tr></thead>
          <tbody>
            <tr><td>Peças retiradas</td><td class="r num">${a.pecasRetiradas}</td><td class="r num">${ant.pecasRetiradas}</td>${variacaoCel(a.pecasRetiradas, ant.pecasRetiradas)}</tr>
            <tr><td>Faltas de material em aula</td><td class="r num">${a.faltas}</td><td class="r num">${ant.faltas}</td>${variacaoCel(a.faltas, ant.faltas, { menorMelhor: true })}</tr>
            <tr><td>Avarias</td><td class="r num">${a.avarias}</td><td class="r num">${ant.avarias}</td>${variacaoCel(a.avarias, ant.avarias, { menorMelhor: true })}</tr>
            <tr><td>Gasto em compras</td><td class="r num">${fmtMoeda(a.gasto)}</td><td class="r num">${fmtMoeda(ant.gasto)}</td>${variacaoCel(a.gasto, ant.gasto, { moeda: true })}</tr>
            <tr><td>Total de registros</td><td class="r num">${a.registros}</td><td class="r num">${ant.registros}</td>${variacaoCel(a.registros, ant.registros)}</tr>
          </tbody></table></div>
        <p class="fonte-fig">${fonte}</p>

        <h2><span class="n">3</span> Ocorrências</h2>
        <p class="corpo">${totalOc
          ? `Foram ${totalOc} ocorrências no período. A semana de ${pico.rotulo} teve o maior número, ${pico.falta + pico.avaria} (Figura 1).${r.ranking.length ? ` ${r.ranking[0].nome} foi o item com mais problemas (Figura 2).` : ''}`
          : 'Não houve faltas nem avarias registradas no período.'}</p>
        ${totalOc ? `
          ${fig('Faltas e avarias por semana')}
          ${legenda([{ nome: 'Falta', cor: 'laranja' }, { nome: 'Avaria', cor: 'azul' }])}
          <div class="fig" id="g-semanas"><svg role="img" aria-label="Faltas e avarias por semana"></svg></div>
          <p class="fonte-fig">${fonte}</p>
          ${tabelaDados(['Semana', 'Faltas', 'Avarias'], r.semanas.map((s) => [`${fmtData(s.inicio)} a ${fmtData(s.fim)}`, s.falta, s.avaria]))}
          ${fig('Itens com mais faltas e avarias')}
          ${barrasHorizontais(r.ranking.map((x) => ({ rotulo: x.nome, valor: x.total, tip: `${x.nome}: ${x.falta} faltas, ${x.avaria} avarias` })), { cor: 'laranja' })}
          <p class="fonte-fig">${fonte}</p>
          ${tabelaDados(['Item', 'Faltas', 'Avarias', 'Total'], r.ranking.map((x) => [x.nome, x.falta, x.avaria, x.total]))}` : ''}

        <h2><span class="n">4</span> Cobertura do estoque</h2>
        <p class="corpo">${piores.length
          ? `${piores.length} itens têm menos do que o necessário. O mais crítico é ${piores[0].nome}, com ${piores[0].pct}% (Figura ${nFig + 1}). Necessário é o maior valor entre o mínimo cadastrado e o que o experimento mais exigente pede.`
          : 'Todos os itens têm pelo menos o necessário.'}</p>
        ${piores.length ? `
          ${fig('Quanto do necessário cada item tem hoje (o traço marca 100%)')}
          ${barrasHorizontais(piores.map((c) => ({ rotulo: c.nome, valor: c.pct, texto: `${c.tem} de ${c.precisa}`, tip: `${c.nome}: tem ${c.tem}, precisa de ${c.precisa} (${c.pct}%)` })), { cor: 'azul', max: 100, referencia: 100 })}
          <p class="fonte-fig">Fonte: estoque em ${fmtData(hojeISO())}, mínimos cadastrados e roteiros de experimento ativos.</p>
          ${tabelaDados(['Item', 'Tem', 'Precisa', '%'], piores.map((c) => [c.nome, c.tem, c.precisa, `${c.pct}%`]))}` : ''}
        ${r.calibracoes.length ? `
          ${tab('Calibração e manutenção nos próximos 30 dias')}
          <div class="tabela-wrap"><table><thead><tr><th>Equipamento</th><th>Patrimônio</th><th>Data</th><th>Situação</th></tr></thead>
          <tbody>${r.calibracoes.map((c) => `<tr><td>${esc(c.item.nome)}</td><td>${esc(c.item.patrimonio || '')}</td><td class="num">${fmtData(c.data)}</td><td>${c.vencida ? `<b style="color:var(--vermelho)">vencida há ${-c.faltam} dias</b>` : `em ${c.faltam} dias`}</td></tr>`).join('')}</tbody></table></div>` : ''}

        <h2><span class="n">5</span> Compras e uso</h2>
        <p class="corpo">${gastoTotal ? `O laboratório gastou ${fmtMoeda(gastoTotal)} em compras no período (Figura ${nFig + 1}).` : 'Nenhuma compra foi lançada no período.'} ${r.usoProfessor.length ? `${r.usoProfessor[0].nome} foi quem mais retirou material, ${r.usoProfessor[0].pecas} peças (Figura ${nFig + (gastoTotal ? 2 : 1)}).` : ''}</p>
        ${gastoTotal ? `
          ${fig('Gasto com compras por mês')}
          <div class="fig" id="g-gasto"><svg role="img" aria-label="Gasto com compras por mês"></svg></div>
          <p class="fonte-fig">${fonte}</p>
          ${tabelaDados(['Mês', 'Gasto'], r.gastoMensal.map((m) => [m.rotulo, fmtMoeda(m.valor)]))}` : ''}
        ${r.usoProfessor.length ? `
          ${fig('Peças retiradas por professor')}
          ${barrasHorizontais(r.usoProfessor.map((x) => ({ rotulo: x.nome, valor: x.pecas, tip: `${x.nome}: ${x.pecas} peças` })), { cor: 'azul' })}
          <p class="fonte-fig">${fonte}</p>
          ${tabelaDados(['Professor', 'Peças'], r.usoProfessor.map((x) => [x.nome, x.pecas]))}` : ''}

        <h2><span class="n">6</span> Recomendações</h2>
        ${r.recomendacoes.length ? `<ol class="numerada">${r.recomendacoes.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>` : '<p class="corpo">Nenhuma recomendação para o período.</p>'}

        <h2><span class="n">7</span> Lista de compra</h2>
        ${r.comprar.length ? `
          <p class="corpo">A Tabela ${nTab + 1} lista o que comprar para voltar ao necessário, por prioridade. Total estimado: ${fmtMoeda(r.custo)}.</p>
          ${tab('Itens a comprar')}
          <div class="tabela-wrap"><table class="stack">
          <thead><tr><th>Item</th><th>Prioridade</th><th class="r">Tem</th><th class="r">Comprar</th><th class="r">Custo</th><th>Motivo</th></tr></thead>
          <tbody>${r.comprar.map((l) => `<tr>
            <td data-l="Item"><b>${esc(l.item.nome)}</b></td><td data-l="Prioridade">${tagPrioridade(l.prioridade)}</td>
            <td data-l="Tem" class="r num">${l.item.qtd}</td><td data-l="Comprar" class="r num"><b>${l.sugestao}</b></td>
            <td data-l="Custo" class="r num">${l.custoEstimado ? fmtMoeda(l.custoEstimado) : '—'}</td><td data-l="Motivo" class="muted">${esc(l.motivos[0] || '')}</td></tr>`).join('')}
            <tr><td colspan="4"><b>Total</b></td><td class="r num"><b>${fmtMoeda(r.custo)}</b></td><td></td></tr></tbody></table></div>
          <p class="fonte-fig">Custo pelo último preço de compra registrado de cada item.</p>`
          : '<p class="corpo">Nada a comprar.</p>'}

        <h2><span class="n">8</span> Método</h2>
        <ul class="motivos" style="font-size:15px;max-width:72ch">
          <li>Faltas e avarias: número de registros feitos no período (cada registro conta uma vez). Registros anulados não entram.</li>
          <li>Peças retiradas: soma das quantidades registradas como retirada.</li>
          <li>Gasto em compras: quantidade × preço unitário de cada entrada lançada no período.</li>
          <li>Necessário: o maior entre o mínimo cadastrado e a demanda do experimento ativo mais exigente (por bancada × bancadas).</li>
          <li>Comprar: necessário − estoque atual. Custo: comprar × último preço registrado.</li>
          <li>Mínimo sugerido: (demanda da aula + consumo de 1 mês) × 1,2. Só é recomendado quando passa 20% do mínimo atual.</li>
          <li>Contagem: % dos itens contados no armário cuja quantidade batia com o sistema.</li>
        </ul>
        <p class="doc-pe">Relatório gerado automaticamente pelo sistema de estoque a partir dos registros, sem estimativas manuais.</p>
      </article>
    </div>`;

    if (totalOc) {
      limpezas.push(colunas($('#g-semanas', main),
        r.semanas.map((s) => ({ rotulo: s.rotulo, valores: { falta: s.falta, avaria: s.avaria }, tip: `Semana de ${s.rotulo}: ${s.falta} faltas, ${s.avaria} avarias` })),
        [{ chave: 'falta', nome: 'Falta', cor: 'laranja' }, { chave: 'avaria', nome: 'Avaria', cor: 'azul' }]));
    }
    if (gastoTotal) {
      limpezas.push(colunas($('#g-gasto', main),
        r.gastoMensal.map((m) => ({ rotulo: m.rotulo, valores: { v: m.valor }, tip: `${m.rotulo}: ${fmtMoeda(m.valor)}` })),
        [{ chave: 'v', nome: 'Gasto', cor: 'azul' }],
        { formatar: (v) => (v >= 1000 ? `R$${Math.round(v / 1000)} mil` : `R$${Math.round(v)}`) }));
    }
    limpezas.push(ligarDicas($('#rel-raiz', main)));

    $('#rel-raiz', main).addEventListener('click', (e) => {
      const v = e.target.closest('[data-dias]')?.dataset.dias;
      if (v) { dias = Number(v); try { localStorage.setItem(CHAVE, v); } catch { /* ok */ } buscar(dias).then((m) => { movimentos = m; desenhar(); }); }
    });
    $('#copiar-resumo', main).onclick = () => copiarTexto(resumoEmTexto(r, fmtMoeda), 'Resumo copiado.');
    $('#imprimir', main).onclick = () => {
      // Dentro de uma moldura protegida (como o artefato do Claude) o navegador bloqueia a impressão
      // sem avisar nada. Nesse caso, explicamos em vez de deixar o botão "morto".
      const emMoldura = (() => { try { return window.self !== window.top; } catch { return true; } })();
      if (!emMoldura) { window.print(); return; }
      const dlg = document.createElement('dialog');
      dlg.innerHTML = `
        <div class="dlg-cab"><h2>Salvar em PDF</h2><button type="button" class="link" data-fechar>Fechar</button></div>
        <div class="dlg-corpo">
          <p>Aqui, nesta visualização, o navegador bloqueia impressão e download por segurança.</p>
          <p>No site publicado (GitHub Pages) funciona assim: toque em <b>Imprimir ou salvar PDF</b>, escolha <b>Salvar como PDF</b> como impressora e salve. No celular Android: Compartilhar → Imprimir → Salvar como PDF.</p>
          <p class="small">Enquanto isso, dá para copiar o resumo em texto e colar num e-mail ou documento.</p>
        </div>
        <div class="dlg-pe"><button type="button" class="prim" id="dlg-copiar">Copiar resumo</button></div>`;
      document.body.append(dlg);
      dlg.addEventListener('close', () => dlg.remove());
      dlg.querySelector('[data-fechar]').onclick = () => dlg.close();
      dlg.querySelector('#dlg-copiar').onclick = () => copiarTexto(resumoEmTexto(r, fmtMoeda), 'Resumo copiado.');
      dlg.showModal();
    };
  }

  desenhar();
  return () => limpezas.forEach((f) => f());
}
