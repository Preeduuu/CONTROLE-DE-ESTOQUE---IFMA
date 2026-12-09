// Agenda de aulas práticas: o professor agenda o experimento, o sistema confere o material
// e gera a lista de separação (o que tirar de cada armário antes da aula).

import { $, esc, toast, confirmar, partesData, copiarTexto, abasAulas } from '../ui/dom.js';
import { viabilidadeExperimento, listaSeparacao, proximasAulas } from '../core/stock.js';
import { hojeISO, fmtData } from '../core/dates.js';

export async function render(main, store) {
  let itens, experimentos, aulas, professores;
  const editavel = store.podeEditar();

  async function carregar() {
    [itens, experimentos, aulas, professores] = await Promise.all([store.listarItens(), store.listarExperimentos(), store.listarAulas(), store.listarProfessores()]);
    desenhar();
  }

  function linhaAula(a, porId, exps) {
    const exp = exps.get(a.experimentoId);
    const p = partesData(a.data);
    const v = exp ? viabilidadeExperimento(exp, porId, a.bancadas) : null;
    return `<li class="aula">
      <div class="dia ${a.data === hojeISO() ? 'hoje' : ''}"><b>${p.dia}</b><span>${p.mes}</span><span>${p.semana}</span></div>
      <div>
        <b>${esc(exp?.nome || 'Experimento removido')}</b>
        <p class="muted small">${esc(a.turma || '')}${a.turma ? ' — ' : ''}${esc(a.professor || '')}${v ? `, ${v.bancadas} bancadas` : ''}</p>
        ${v && !v.viavel ? `<p class="small" style="color:var(--vermelho);margin-top:2px">Dá para ${v.bancadasPossiveis} de ${v.bancadas} bancadas. Falta: ${v.faltando.map((f) => `${esc(f.nome)} (${f.falta})`).join(', ')}</p>` : ''}
        ${a.obs ? `<p class="small" style="margin-top:2px">${esc(a.obs)}</p>` : ''}
      </div>
      <div class="barra">
        ${v ? (v.viavel ? '<span class="tag">Material ok</span>' : '<span class="tag alta">Falta material</span>') : ''}
        ${exp ? `<button type="button" data-separar="${esc(a.id)}">Separar material</button>` : ''}
        ${editavel ? `<button type="button" class="link" data-editar="${esc(a.id)}">Editar</button>` : ''}
      </div>
    </li>`;
  }

  function desenhar() {
    const porId = new Map(itens.map((i) => [i.id, i]));
    const exps = new Map(experimentos.map((e) => [e.id, e]));
    const futuras = proximasAulas(aulas, Date.now(), 3650);
    const idsFuturas = new Set(futuras.map((a) => a.id));
    const passadas = aulas.filter((a) => !idsFuturas.has(a.id)).sort((a, b) => b.data.localeCompare(a.data));

    main.innerHTML = `<div id="aulas-raiz">
      <div class="cab">
        <div><h1>Aulas</h1><p>Agende o experimento de cada aula. O sistema confere se o material fecha e monta a lista do que separar, armário por armário.</p></div>
        ${editavel ? '<button class="prim" type="button" id="nova">Agendar aula</button>' : ''}
      </div>
      ${abasAulas('aulas')}
      <section>
        <div class="sec-cab"><h2>Próximas</h2><p>${futuras.length} ${futuras.length === 1 ? 'aula' : 'aulas'}</p></div>
        ${futuras.length ? `<ul class="lista">${futuras.map((a) => linhaAula(a, porId, exps)).join('')}</ul>`
          : `<div class="vazio">Nenhuma aula agendada.${editavel ? ' Use “Agendar aula” para planejar a próxima prática.' : ''}</div>`}
      </section>
      ${passadas.length ? `<section>
        <details><summary>Aulas anteriores (${passadas.length})</summary>
          <ul class="lista">${passadas.map((a) => linhaAula(a, porId, exps)).join('')}</ul>
        </details>
      </section>` : ''}</div>`;

    $('#nova', main)?.addEventListener('click', () => editor(null));
    $('#aulas-raiz', main).addEventListener('click', (e) => {
      const sep = e.target.closest('[data-separar]')?.dataset.separar;
      const ed = e.target.closest('[data-editar]')?.dataset.editar;
      if (sep) separar(aulas.find((a) => a.id === sep));
      if (ed) editor(aulas.find((a) => a.id === ed));
    });
  }

  /** Lista de separação com caixas de marcar (fica só na tela; serve para conferir na hora de montar as bancadas). */
  function separar(aula) {
    const exp = experimentos.find((e) => e.id === aula.experimentoId);
    const porId = new Map(itens.map((i) => [i.id, i]));
    const lista = listaSeparacao(exp, aula.bancadas, porId);
    const dlg = document.createElement('dialog');
    dlg.innerHTML = `
      <div class="dlg-cab"><h2>Separar: ${esc(exp.nome)}</h2><button type="button" class="link" data-fechar>Fechar</button></div>
      <div class="dlg-corpo">
        <p class="muted small">${fmtData(aula.data)}, ${esc(aula.turma || '')}, ${aula.bancadas || exp.bancadas} bancadas. Ordenado por local, para fazer uma volta só pelo laboratório.</p>
        <ul class="lista separar">${lista.map((l, i) => `
          <li>
            <input type="checkbox" id="sep${i}" aria-label="Separado: ${esc(l.nome)}">
            <label for="sep${i}" style="display:block;color:var(--tinta);font-size:16px;font-weight:500">
              <span class="nome"><b>${l.total}</b> × ${esc(l.nome)}</span>
              <span class="muted small" style="display:block">${esc(l.local || 'sem local')}, ${l.porBancada} por bancada</span>
            </label>
            ${l.ok ? `<span class="muted small num">tem ${l.tem}</span>` : `<span class="tag alta">tem ${l.tem}</span>`}
          </li>`).join('')}</ul>
        ${exp.descricao ? `<details><summary>Roteiro do experimento</summary><p class="small" style="white-space:pre-wrap">${esc(exp.descricao)}</p></details>` : ''}
      </div>
      <div class="dlg-pe">
        <button type="button" id="sep-copiar">Copiar lista</button>
        <a class="btn prim" href="#registrar">Registrar retirada</a>
      </div>`;
    document.body.append(dlg);
    dlg.addEventListener('close', () => dlg.remove());
    dlg.querySelector('[data-fechar]').onclick = () => dlg.close();
    dlg.querySelector('a').addEventListener('click', () => dlg.close());
    dlg.querySelector('.separar').addEventListener('change', (e) => e.target.closest('li').classList.toggle('feito', e.target.checked));
    dlg.querySelector('#sep-copiar').onclick = () => copiarTexto(
      `Separar para ${exp.nome} (${fmtData(aula.data)}, ${aula.bancadas || exp.bancadas} bancadas)\n` +
      lista.map((l) => `[ ] ${l.total} × ${l.nome} — ${l.local || 'sem local'}${l.ok ? '' : ` (só tem ${l.tem})`}`).join('\n'),
      'Lista copiada.');
    dlg.showModal();
  }

  function editor(aula) {
    const nova = !aula;
    const a = aula ? { ...aula } : { data: hojeISO(), experimentoId: experimentos[0]?.id || '', bancadas: experimentos[0]?.bancadas || 4, professor: '', turma: '', obs: '' };
    const porId = new Map(itens.map((i) => [i.id, i]));
    const profs = [...new Set([...professores.filter((p) => p.ativo !== false).map((p) => p.nome), ...aulas.map((x) => x.professor)].filter(Boolean))];
    const dlg = document.createElement('dialog');
    dlg.innerHTML = `
      <form id="fa" novalidate>
        <div class="dlg-cab"><h2>${nova ? 'Agendar aula' : 'Editar aula'}</h2><button type="button" class="link" data-fechar>Fechar</button></div>
        <div class="dlg-corpo">
          ${experimentos.length ? '' : '<div class="erros">Cadastre um experimento antes de agendar. <a href="#experimentos">Ir para experimentos</a></div>'}
          <div class="campos">
            <label><span class="req">Data</span><input name="data" type="date" value="${esc(a.data)}"></label>
            <label class="largo"><span class="req">Experimento</span><select name="experimentoId">${experimentos.map((e) => `<option value="${esc(e.id)}" ${e.id === a.experimentoId ? 'selected' : ''}>${esc(e.nome)}</option>`).join('')}</select></label>
            <label><span class="req">Bancadas</span><input name="bancadas" type="number" min="1" step="1" value="${a.bancadas}"></label>
            <label><span class="req">Professor</span><input name="professor" list="profs-aula" value="${esc(a.professor)}"><datalist id="profs-aula">${profs.map((p) => `<option value="${esc(p)}">`).join('')}</datalist></label>
            <label>Turma<input name="turma" value="${esc(a.turma)}" placeholder="Ex.: Física III — T01"></label>
            <label class="largo">Observação<input name="obs" value="${esc(a.obs)}" maxlength="200"></label>
          </div>
          <div id="prev-aula"></div>
          <div class="erros" id="aerros" role="alert"></div>
        </div>
        <div class="dlg-pe">
          ${nova ? '' : '<button type="button" class="perigo esq" id="excluir">Excluir</button>'}
          <button type="submit" class="prim">${nova ? 'Agendar' : 'Salvar'}</button>
        </div>
      </form>`;
    document.body.append(dlg);
    const f = dlg.querySelector('#fa');
    dlg.addEventListener('close', () => dlg.remove());
    dlg.querySelector('[data-fechar]').onclick = () => dlg.close();

    const previa = () => {
      const exp = experimentos.find((e) => e.id === f.experimentoId.value);
      if (!exp) return;
      const v = viabilidadeExperimento(exp, porId, parseInt(f.bancadas.value, 10) || 1);
      dlg.querySelector('#prev-aula').innerHTML = v.viavel
        ? `<p class="small">O estoque atual cobre as ${v.bancadas} bancadas.</p>`
        : `<div class="erros">Com o estoque de hoje dá para ${v.bancadasPossiveis} de ${v.bancadas} bancadas. Falta: ${v.faltando.map((x) => `${esc(x.nome)} (${x.falta})`).join(', ')}. A falta já entra na lista de reposição.</div>`;
    };
    f.experimentoId.addEventListener('change', () => {
      const exp = experimentos.find((e) => e.id === f.experimentoId.value);
      if (exp && nova) f.bancadas.value = exp.bancadas;
      previa();
    });
    f.bancadas.addEventListener('input', previa);
    previa();

    dlg.querySelector('#excluir')?.addEventListener('click', async () => {
      if (!(await confirmar('Excluir esta aula da agenda?', { ok: 'Excluir', perigo: true }))) return;
      await store.excluirAula(a.id); dlg.close(); toast('Aula excluída.'); carregar();
    });

    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const dados = {
        ...(a.id ? { id: a.id } : {}),
        data: f.data.value, experimentoId: f.experimentoId.value, bancadas: parseInt(f.bancadas.value, 10),
        professor: f.professor.value.trim(), turma: f.turma.value.trim(), obs: f.obs.value.trim(),
      };
      const erros = [];
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dados.data)) erros.push('Informe a data.');
      if (!dados.experimentoId) erros.push('Escolha o experimento.');
      if (!Number.isInteger(dados.bancadas) || dados.bancadas < 1) erros.push('Bancadas deve ser ≥ 1.');
      if (!dados.professor) erros.push('Informe o professor.');
      if (erros.length) { dlg.querySelector('#aerros').textContent = erros.join(' '); return; }
      try { await store.salvarAula(dados); dlg.close(); toast(nova ? 'Aula agendada.' : 'Aula salva.'); carregar(); }
      catch (err) { dlg.querySelector('#aerros').textContent = err.message; }
    });
    dlg.showModal();
  }

  await carregar();
  return store.observar(carregar);
}
