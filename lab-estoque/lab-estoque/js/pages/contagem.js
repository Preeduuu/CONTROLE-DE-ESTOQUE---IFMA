// CONTAGEM PERIÓDICA do armário (v5).
// O professor conta o que tem de verdade; o sistema compara com o que deveria ter.
// A % que bate ("acurácia") mostra se os alunos estão registrando tudo. As diferenças
// viram ajustes no histórico, com a observação "Contagem de dd/mm".

import { $, esc, toast, confirmar } from '../ui/dom.js';
import { compararContagem } from '../core/stock.js';
import { hojeISO, fmtData } from '../core/dates.js';

const RASCUNHO = 'labestoque:contagem-rascunho';
const lerRascunho = () => { try { return JSON.parse(localStorage.getItem(RASCUNHO) || '{}'); } catch { return {}; } };
const gravarRascunho = (v) => { try { localStorage.setItem(RASCUNHO, JSON.stringify(v)); } catch { /* ok */ } };

export async function render(main, store) {
  const [itens, contagens] = await Promise.all([store.listarItens(), store.listarContagens()]);
  const contados = lerRascunho(); // a contagem leva tempo: o que já foi digitado fica salvo no navegador
  const porLocal = new Map();
  for (const i of [...itens].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))) {
    const k = i.local || 'Sem local';
    if (!porLocal.has(k)) porLocal.set(k, []);
    porLocal.get(k).push(i);
  }
  const locais = [...porLocal.keys()].sort((a, b) => a.localeCompare(b, 'pt-BR'));

  main.innerHTML = `<div id="cont-raiz">
    <div class="cab"><div>
      <h1>Contagem do armário</h1>
      <p>Conte cada item e digite o número. Pode parar e continuar depois: o que já foi digitado fica salvo neste aparelho. No fim, o sistema mostra o que não bateu e corrige o estoque.</p>
    </div><a class="btn" href="#itens">Voltar ao estoque</a></div>

    <p id="resumo-cont" class="faixa"></p>

    ${locais.map((loc) => `<section>
      <h2 style="margin-bottom:8px">${esc(loc)}</h2>
      <ul class="lista contar">${porLocal.get(loc).map((i) => `
        <li>
          <div><b>${esc(i.nome)}</b><p class="muted small">No sistema: ${i.qtd} ${esc(i.unidade || 'un')}${i.patrimonio ? `, patrimônio ${esc(i.patrimonio)}` : ''}</p></div>
          <label class="oculto" for="c-${esc(i.id)}">Contado: ${esc(i.nome)}</label>
          <input id="c-${esc(i.id)}" data-item="${esc(i.id)}" type="number" inputmode="numeric" min="0" step="1" placeholder="—" value="${contados[i.id] ?? ''}">
          <span class="dif" data-dif="${esc(i.id)}"></span>
        </li>`).join('')}</ul>
    </section>`).join('')}

    <div class="barra" style="margin-top:28px">
      <button type="button" class="prim" id="conferir">Conferir e corrigir o estoque</button>
      <button type="button" id="limpar">Limpar números</button>
    </div>

    <section>
      <h2 style="margin-bottom:10px">Contagens anteriores</h2>
      ${contagens.length ? `<div class="tabela-wrap"><table class="stack">
        <thead><tr><th>Data</th><th class="r">Itens contados</th><th class="r">Diferenças</th><th class="r">Bateu</th><th>Responsável</th></tr></thead>
        <tbody>${contagens.map((c) => `<tr><td data-l="Data">${fmtData(c.data)}</td><td data-l="Itens contados" class="r num">${c.itensContados}</td>
          <td data-l="Diferenças" class="r num">${c.divergencias}</td><td data-l="Bateu" class="r num"><b>${c.acuracia}%</b></td><td data-l="Responsável">${esc(c.responsavel || '')}</td></tr>`).join('')}</tbody>
      </table></div>` : '<div class="vazio">Nenhuma contagem ainda. A primeira serve de ponto de partida.</div>'}
    </section>
  </div>`;

  const atualizar = () => {
    const r = compararContagem(itens, contados);
    $('#resumo-cont', main).textContent = r.itensContados
      ? `${r.itensContados} de ${itens.length} itens contados. ${r.divergencias ? `${r.divergencias} ${r.divergencias === 1 ? 'não bateu' : 'não bateram'} com o sistema.` : 'Todos bateram até agora.'}`
      : `Nenhum item contado ainda (${itens.length} no total).`;
    for (const i of itens) {
      const el = main.querySelector(`[data-dif="${CSS.escape(i.id)}"]`);
      const v = contados[i.id];
      if (v === undefined || v === '') { el.textContent = ''; el.className = 'dif'; continue; }
      const d = Number(v) - i.qtd;
      el.textContent = d === 0 ? 'bateu' : d > 0 ? `+${d}` : `${d}`;
      el.className = `dif ${d === 0 ? 'ok' : 'nao'}`;
    }
  };
  atualizar();

  $('#cont-raiz', main).addEventListener('input', (e) => {
    const id = e.target.dataset?.item;
    if (!id) return;
    if (e.target.value === '') delete contados[id]; else contados[id] = e.target.value;
    gravarRascunho(contados); atualizar();
  });
  $('#limpar', main).onclick = async () => {
    if (!(await confirmar('Apagar todos os números digitados nesta contagem?', { ok: 'Apagar', perigo: true }))) return;
    gravarRascunho({}); render(main, store);
  };
  $('#conferir', main).onclick = () => conferir();

  function conferir() {
    const r = compararContagem(itens, contados);
    if (!r.itensContados) { toast('Conte pelo menos um item.'); return; }
    const dlg = document.createElement('dialog');
    dlg.innerHTML = `
      <div class="dlg-cab"><h2>Resultado da contagem</h2><button type="button" class="link" data-fechar>Fechar</button></div>
      <div class="dlg-corpo">
        <p><b>${r.acuracia}%</b> dos ${r.itensContados} itens contados batiam com o sistema.</p>
        ${r.detalhes.length ? `<div class="tabela-wrap"><table><thead><tr><th>Item</th><th class="r">Sistema</th><th class="r">Contado</th><th class="r">Diferença</th></tr></thead>
          <tbody>${r.detalhes.map((x) => `<tr><td>${esc(x.nome)}</td><td class="r num">${x.sistema}</td><td class="r num">${x.contado}</td><td class="r num"><b>${x.diferenca > 0 ? '+' : ''}${x.diferenca}</b></td></tr>`).join('')}</tbody></table></div>
          <p class="small">Ao confirmar, o estoque desses itens passa a ser o número contado. Cada correção fica no histórico como ajuste, com a observação da contagem.</p>`
        : '<p>Nada a corrigir.</p>'}
        <label>Responsável pela contagem<input id="resp-cont" maxlength="80" placeholder="Seu nome"></label>
        <div class="erros" id="cerros"></div>
      </div>
      <div class="dlg-pe"><button type="button" class="prim" id="aplicar">${r.detalhes.length ? `Corrigir ${r.detalhes.length} e salvar contagem` : 'Salvar contagem'}</button></div>`;
    document.body.append(dlg);
    dlg.addEventListener('close', () => dlg.remove());
    dlg.querySelector('[data-fechar]').onclick = () => dlg.close();
    dlg.querySelector('#aplicar').onclick = async (ev) => {
      const resp = dlg.querySelector('#resp-cont').value.trim();
      if (!resp) { dlg.querySelector('#cerros').textContent = 'Informe quem fez a contagem.'; return; }
      ev.target.disabled = true; ev.target.textContent = 'Salvando…';
      try {
        const hoje = hojeISO();
        for (const x of r.detalhes) {
          await store.registrarMovimento({ itemId: x.itemId, tipo: 'ajuste', qtd: x.contado, professor: resp, data: hoje, obs: `Contagem de ${fmtData(hoje)}: sistema ${x.sistema}, contado ${x.contado}` });
        }
        await store.salvarContagem({ data: hoje, itensContados: r.itensContados, divergencias: r.divergencias, acuracia: r.acuracia, detalhes: r.detalhes, responsavel: resp });
        gravarRascunho({});
        dlg.close();
        toast('Contagem salva e estoque corrigido.');
        render(main, store);
      } catch (e) {
        dlg.querySelector('#cerros').textContent = e.message;
        ev.target.disabled = false; ev.target.textContent = 'Tentar de novo';
      }
    };
    dlg.showModal();
  }
}
