// Histórico completo de movimentos com filtros (trilha de auditoria).
// Serve para responder "quem pegou?", "quando faltou?" e para exportar para planilha.

import { $, esc, fmtMoeda, copiarTexto, baixarArquivo, normalizar, abasRelatorio } from '../ui/dom.js';
import { TIPOS } from '../core/stock.js';
import { paraCSV } from '../core/csv.js';
import { fmtData, hojeISO, diasAtrasISO } from '../core/dates.js';
import { toast } from '../ui/dom.js';

const PERIODOS = [['7', '7 dias'], ['30', '30 dias'], ['90', '90 dias'], ['365', '12 meses'], ['', 'Tudo']];

export async function render(main, store) {
  // Carrega por período (não baixa anos de histórico de uma vez). "Tudo" busca desde o início.
  const carregarDesde = (dias) => store.listarMovimentos({ desde: dias ? diasAtrasISO(Number(dias)) : '2000-01-01', incluirAnulados: true });
  let movimentos = await carregarDesde(90);
  const editavel = store.podeEditar();
  const professores = [...new Set(movimentos.map((m) => m.professor).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const f = { q: '', tipo: '', prof: '', dias: '90' };

  main.innerHTML = `
    <div class="cab">
      <div><h1>Relatório</h1><p>Tudo o que entrou, saiu, faltou ou quebrou. Cada mudança de quantidade fica registrada aqui, inclusive ajustes de inventário.</p></div>
    </div>
    ${abasRelatorio('historico')}
    <div class="barra" style="margin-bottom:18px">
      <input type="search" id="q" placeholder="Buscar item ou observação">
      <select id="tipo" aria-label="Tipo"><option value="">Todos os tipos</option>${Object.entries(TIPOS).map(([k, t]) => `<option value="${k}">${t.label}</option>`).join('')}</select>
      <select id="prof" aria-label="Professor"><option value="">Todos os professores</option>${professores.map((p) => `<option>${esc(p)}</option>`).join('')}</select>
      <select id="dias" aria-label="Período">${PERIODOS.map(([v, l]) => `<option value="${v}" ${v === f.dias ? 'selected' : ''}>${l}</option>`).join('')}</select>
    </div>
    <div class="sec-cab"><p id="contagem"></p><div class="barra"><button type="button" id="copiar">Copiar CSV</button><button type="button" id="baixar">Baixar CSV</button></div></div>
    <div id="tabela"></div>`;

  const filtrados = () => {
    const q = normalizar(f.q);
    const desde = f.dias ? diasAtrasISO(Number(f.dias)) : '';
    return movimentos.filter((m) => (!f.tipo || m.tipo === f.tipo) && (!f.prof || m.professor === f.prof) &&
      (!desde || m.data >= desde) && (!q || normalizar(`${m.itemNome} ${m.obs}`).includes(q)));
  };

  function desenhar() {
    const lista = filtrados();
    const porTipo = Object.keys(TIPOS).map((k) => [k, lista.filter((m) => m.tipo === k && !m.anulado).length]).filter(([, n]) => n);
    const validosN = lista.filter((m) => !m.anulado);
    $('#contagem', main).textContent = `${validosN.length} registros${lista.length > validosN.length ? ` (+${lista.length - validosN.length} anulados)` : ''}` + (porTipo.length ? ` — ${porTipo.map(([k, n]) => `${n} ${TIPOS[k].label.toLowerCase()}`).join(', ')}` : '');
    $('#tabela', main).innerHTML = lista.length ? `<div class="tabela-wrap"><table class="stack">
      <thead><tr><th>Data</th><th>Tipo</th><th>Item</th><th class="r">Qtd</th><th>Responsável</th><th>Observação</th>${editavel ? '<th></th>' : ''}</tr></thead>
      <tbody>${lista.map((m) => `<tr class="${m.anulado ? 'anulado' : ''}">
        <td data-l="Data" class="num">${fmtData(m.data)}</td>
        <td data-l="Tipo"><span class="tag ${['falta', 'avaria'].includes(m.tipo) ? 'alta' : ''}">${esc(TIPOS[m.tipo]?.label || m.tipo)}</span></td>
        <td data-l="Item"><b>${esc(m.itemNome || m.itemId)}</b></td>
        <td data-l="Qtd" class="r num">${m.qtd}${m.tipo === 'entrada' && m.precoUnit != null ? `<br><span class="muted small">${fmtMoeda(m.precoUnit)}/un</span>` : ''}</td>
        <td data-l="Responsável">${esc(m.professor)}</td>
        <td data-l="Observação" class="muted">${m.anulado ? `<b>Anulado:</b> ${esc(m.motivoAnulacao || '')}. ` : ''}${esc(m.obs || '')}${m.temFoto ? (m.obs ? ', ' : '') + 'com foto' : ''}</td>
        ${editavel ? `<td>${m.anulado ? '' : `<button type="button" class="link" data-anular="${esc(m.id)}">Anular</button>`}</td>` : ''}
      </tr>`).join('')}</tbody></table></div>`
      : '<div class="vazio">Nenhum registro com esses filtros.</div>';
  }

  const csv = () => paraCSV(filtrados(), [
    { titulo: 'Data', valor: (m) => fmtData(m.data) },
    { titulo: 'Tipo', valor: (m) => TIPOS[m.tipo]?.label || m.tipo },
    { titulo: 'Item', valor: (m) => m.itemNome },
    { titulo: 'Quantidade', valor: (m) => m.qtd },
    { titulo: 'Preço unit.', valor: (m) => (m.precoUnit ?? '').toString().replace('.', ',') },
    { titulo: 'Responsável', valor: (m) => m.professor },
    { titulo: 'Observação', valor: (m) => m.obs },
  ]);

  $('#q', main).addEventListener('input', (e) => { f.q = e.target.value; desenhar(); });
  $('#tipo', main).onchange = (e) => { f.tipo = e.target.value; desenhar(); };
  $('#prof', main).onchange = (e) => { f.prof = e.target.value; desenhar(); };
  $('#dias', main).onchange = async (e) => { f.dias = e.target.value; movimentos = await carregarDesde(f.dias); desenhar(); };
  $('#tabela', main).addEventListener('click', (e) => {
    const id = e.target.closest('[data-anular]')?.dataset.anular;
    if (id) anular(movimentos.find((m) => m.id === id));
  });

  /** Professor anula um registro errado: a quantidade volta ao que era e o registro fica riscado, com o motivo. */
  function anular(m) {
    const dlg = document.createElement('dialog');
    dlg.innerHTML = `<form id="fan" novalidate>
      <div class="dlg-cab"><h2>Anular registro</h2><button type="button" class="link" data-fechar>Fechar</button></div>
      <div class="dlg-corpo">
        <p>${esc(TIPOS[m.tipo]?.label || m.tipo)} de ${m.qtd} × <b>${esc(m.itemNome)}</b>, ${fmtData(m.data)}, ${esc(m.professor)}.</p>
        <p class="small">O estoque volta ao que era antes deste registro. Ele continua no histórico, riscado, com o motivo.</p>
        <label><span class="req">Motivo</span><input name="motivo" maxlength="140" placeholder="Ex.: aluno registrou duas vezes"></label>
        <div class="erros" id="anerr"></div>
      </div>
      <div class="dlg-pe"><button type="submit" class="prim">Anular</button></div></form>`;
    document.body.append(dlg);
    dlg.addEventListener('close', () => dlg.remove());
    dlg.querySelector('[data-fechar]').onclick = () => dlg.close();
    dlg.querySelector('#fan').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const motivo = ev.target.motivo.value.trim();
      if (!motivo) { dlg.querySelector('#anerr').textContent = 'Escreva o motivo.'; return; }
      try {
        await store.anularMovimento(m.id, motivo);
        dlg.close(); toast('Registro anulado.');
        movimentos = await carregarDesde(f.dias); desenhar();
      } catch (err) { dlg.querySelector('#anerr').textContent = err.message; }
    });
    dlg.showModal();
  }
  $('#copiar', main).onclick = () => copiarTexto(csv().replace(/^﻿/, '').replace(/;/g, '\t'), 'Copiado. Cole no Excel ou no Planilhas.');
  $('#baixar', main).onclick = () => baixarArquivo(`historico-${hojeISO()}.csv`, csv());
  desenhar();
}
