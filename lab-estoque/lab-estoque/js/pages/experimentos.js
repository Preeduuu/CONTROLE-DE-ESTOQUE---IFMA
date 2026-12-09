// Roteiros de experimentos: materiais por bancada × nº de bancadas, cruzados com o estoque.

import { $, esc, toast, confirmar, abasAulas } from '../ui/dom.js';
import { viabilidadeExperimento } from '../core/stock.js';

export async function render(main, store) {
  let itens = [], experimentos = [];
  const editavel = store.podeEditar();

  async function carregar() {
    [itens, experimentos] = await Promise.all([store.listarItens(), store.listarExperimentos()]);
    itens.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    experimentos.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    desenhar();
  }

  function desenhar() {
    const porId = new Map(itens.map((i) => [i.id, i]));
    main.innerHTML = `
      <div class="cab">
        <div><h1>Aulas</h1><p>Cada roteiro diz o que uma bancada precisa. O sistema multiplica pelas bancadas e confere com o estoque.</p></div>
        ${editavel ? '<button class="prim" type="button" id="novo">Novo roteiro</button>' : ''}
      </div>
      ${abasAulas('experimentos')}
      ${experimentos.length ? `<ul class="lista">${experimentos.map((e) => {
        const v = viabilidadeExperimento(e, porId);
        const status = e.ativo === false ? '<span class="tag">Inativo</span>' : v.viavel ? '<span class="tag">Pronto</span>' : '<span class="tag alta">Falta material</span>';
        return `<li>
          <div class="linha"><b>${esc(e.nome)}</b>${status}</div>
          <p class="muted small" style="margin-top:4px">${e.materiais.length} materiais, ${e.bancadas} bancadas, dá para montar <span class="num">${Math.min(v.bancadasPossiveis, 99)}</span></p>
          ${v.faltando.length ? `<p class="small" style="margin-top:4px;color:var(--alta)">Falta: ${v.faltando.map((f) => `${esc(f.nome)} (tem ${f.tem}, precisa ${f.precisa})`).join('; ')}</p>` : ''}
          <button type="button" class="link" data-abrir="${esc(e.id)}" style="padding-left:0">${editavel ? 'Abrir e editar' : 'Ver roteiro'}</button>
        </li>`;
      }).join('')}</ul>` : '<div class="vazio">Nenhum roteiro cadastrado.</div>'}`;

    $('#novo', main)?.addEventListener('click', () => abrirEditor(null));
    main.querySelector('.lista')?.addEventListener('click', (ev) => {
      const id = ev.target.closest('[data-abrir]')?.dataset.abrir;
      if (id) abrirEditor(experimentos.find((x) => x.id === id));
    });
  }

  function abrirEditor(exp) {
    const novo = !exp;
    const e = exp ? JSON.parse(JSON.stringify(exp)) : { nome: '', descricao: '', bancadas: 4, ativo: true, materiais: [] };
    const dis = editavel ? '' : 'disabled';
    const porId = new Map(itens.map((i) => [i.id, i]));
    const opcoes = (sel) => `<option value="">Escolha o material…</option>` + itens.map((i) => `<option value="${esc(i.id)}" ${i.id === sel ? 'selected' : ''}>${esc(i.nome)} (${i.qtd})</option>`).join('');

    const dlg = document.createElement('dialog');
    dlg.innerHTML = `
      <form id="fe" novalidate>
        <div class="dlg-cab"><h2>${novo ? 'Novo experimento' : esc(e.nome)}</h2><button type="button" class="link" data-fechar>Fechar</button></div>
        <div class="dlg-corpo">
          <div class="campos">
            <label class="largo"><span class="req">Nome</span><input name="nome" value="${esc(e.nome)}" placeholder="Ex.: Teste de transformador" ${dis}></label>
            <label><span class="req">Bancadas por aula</span><input name="bancadas" type="number" min="1" step="1" value="${e.bancadas}" ${dis}></label>
            <label class="check" style="align-self:end"><input type="checkbox" name="ativo" ${e.ativo !== false ? 'checked' : ''} ${dis}> Ativo (entra no cálculo de reposição)</label>
            <label class="largo">Roteiro / procedimento<textarea name="descricao" rows="5" ${dis}>${esc(e.descricao)}</textarea></label>
          </div>
          <fieldset>
            <legend>Materiais por bancada</legend>
            <div id="mats"></div>
            ${editavel ? '<button type="button" id="addmat" style="margin-top:10px">Adicionar material</button>' : ''}
          </fieldset>
          <div id="previa"></div>
          <div class="erros" id="eerros" role="alert"></div>
        </div>
        <div class="dlg-pe">
          ${!novo && editavel ? '<button type="button" class="perigo esq" id="excluir">Excluir</button>' : ''}
          ${editavel ? `<button type="submit" class="prim">${novo ? 'Cadastrar' : 'Salvar'}</button>` : ''}
        </div>
      </form>`;
    document.body.append(dlg);
    const fe = dlg.querySelector('#fe');
    const fechar = () => { dlg.close(); dlg.remove(); };
    dlg.addEventListener('close', () => dlg.remove());
    dlg.querySelector('[data-fechar]').onclick = fechar;

    function lerMateriais() {
      return [...dlg.querySelectorAll('.mat-linha')].map((l) => ({
        itemId: l.querySelector('select').value,
        qtdPorBancada: parseInt(l.querySelector('input').value, 10),
      }));
    }
    function desenharMats() {
      dlg.querySelector('#mats').innerHTML = e.materiais.length ? e.materiais.map((m, i) => `
        <div class="mat-linha" data-i="${i}">
          <label>${i === 0 ? 'Material' : ''}<select aria-label="Material" ${dis}>${opcoes(m.itemId)}</select></label>
          <label>${i === 0 ? 'Por bancada' : ''}<input type="number" aria-label="Quantidade por bancada" min="1" step="1" value="${m.qtdPorBancada}" ${dis}></label>
          ${editavel ? `<button type="button" data-rem="${i}" aria-label="Remover material">×</button>` : '<span></span>'}
        </div>`).join('') : '<p class="muted small">Nenhum material ainda.</p>';
      previa();
    }
    function previa() {
      const bancadas = parseInt(fe.bancadas.value, 10) || 1;
      const mats = lerMateriais().filter((m) => m.itemId && m.qtdPorBancada > 0);
      const v = viabilidadeExperimento({ bancadas, materiais: mats }, porId);
      dlg.querySelector('#previa').innerHTML = mats.length ? `
        <div class="${v.viavel ? '' : 'erros'}" style="${v.viavel ? 'padding:10px 14px;border:1px solid var(--line);border-radius:8px' : ''}">
          ${v.viavel ? `Estoque atual cobre as <b>${bancadas}</b> bancadas.`
            : `Com o estoque atual dá para <b>${v.bancadasPossiveis}</b> de ${bancadas} bancadas. Falta: ${v.faltando.map((f) => `${esc(f.nome)} (${f.falta})`).join(', ')}.`}
        </div>` : '';
    }
    desenharMats();

    dlg.querySelector('#mats').addEventListener('input', () => { e.materiais = lerMateriais(); previa(); });
    dlg.querySelector('#mats').addEventListener('click', (ev) => {
      const i = ev.target.closest('[data-rem]')?.dataset.rem;
      if (i == null) return;
      e.materiais = lerMateriais(); e.materiais.splice(Number(i), 1); desenharMats();
    });
    fe.bancadas.addEventListener('input', previa);
    dlg.querySelector('#addmat')?.addEventListener('click', () => {
      e.materiais = lerMateriais(); e.materiais.push({ itemId: '', qtdPorBancada: 1 }); desenharMats();
      dlg.querySelector('.mat-linha:last-child select')?.focus();
    });
    dlg.querySelector('#excluir')?.addEventListener('click', async () => {
      if (!(await confirmar(`Excluir o experimento "${e.nome}"?`, { ok: 'Excluir', perigo: true }))) return;
      await store.excluirExperimento(e.id); toast('Experimento excluído.'); fechar(); carregar();
    });

    fe.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const mats = lerMateriais();
      const dados = {
        ...(e.id ? { id: e.id } : {}),
        nome: fe.nome.value.trim(), descricao: fe.descricao.value.trim(),
        bancadas: parseInt(fe.bancadas.value, 10), ativo: fe.ativo.checked,
        materiais: mats.filter((m) => m.itemId),
      };
      const erros = [];
      if (!dados.nome) erros.push('Informe o nome.');
      if (!Number.isInteger(dados.bancadas) || dados.bancadas < 1) erros.push('Bancadas deve ser ≥ 1.');
      if (!dados.materiais.length) erros.push('Adicione pelo menos um material.');
      if (dados.materiais.some((m) => !Number.isInteger(m.qtdPorBancada) || m.qtdPorBancada < 1)) erros.push('Quantidade por bancada deve ser ≥ 1.');
      if (new Set(dados.materiais.map((m) => m.itemId)).size !== dados.materiais.length) erros.push('Há material repetido na lista.');
      if (erros.length) { dlg.querySelector('#eerros').textContent = erros.join(' '); return; }
      try { await store.salvarExperimento(dados); toast('Experimento salvo.'); fechar(); carregar(); }
      catch (err) { dlg.querySelector('#eerros').textContent = err.message; }
    });

    dlg.showModal();
  }

  await carregar();
}
