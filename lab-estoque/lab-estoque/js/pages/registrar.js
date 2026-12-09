// Registro rápido (alvo do QR Code). Objetivo: < 15 s no celular.
// Campos obrigatórios: item, tipo, quantidade, professor, data. Foto e observação ficam escondidas.

import { $, $$, esc, toast, thumb, carregarFotosVisiveis, normalizar } from '../ui/dom.js';
import { TIPOS, validarMovimento } from '../core/stock.js';
import { hojeISO } from '../core/dates.js';
import { comprimirImagem } from '../core/image.js';
import { guardarNaFila, ehErroDeRede, filaPendente, filaComErro, enviarFila, limparErrosFila } from '../data/fila.js';

const CHAVE_PROF = 'labestoque:professor';
const lerProf = () => { try { return localStorage.getItem(CHAVE_PROF) || ''; } catch { return ''; } };
const gravarProf = (v) => { try { localStorage.setItem(CHAVE_PROF, v); } catch { /* ok */ } };

export async function render(main, store, itemIdInicial) {
  const [itens, cadastrados] = await Promise.all([store.listarItens(), store.listarProfessores()]);
  itens.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  // v3: o aluno escolhe o professor numa lista (cadastrada pelo professor). Sem lista, cai para digitação.
  const professores = cadastrados.filter((p) => p.ativo !== false).map((p) => p.nome);
  let escolhido = itens.find((i) => i.id === itemIdInicial) || null;
  let foto = null;

  const tipos = Object.entries(TIPOS).filter(([, t]) => t.publico);

  main.innerHTML = `
    <form class="rapido" id="f" novalidate>
      <div id="aviso-fila"></div>
      <div>
        <h1>Registrar material</h1>
        <p class="muted" style="margin-top:6px">Escolha o material, diga o que aconteceu e toque em Registrar. Leva uns 10 segundos.</p>
      </div>

      <div id="area-item"></div>

      <div class="seg" role="radiogroup" aria-label="Tipo de registro">
        ${tipos.map(([k, t], i) => `<label><input type="radio" name="tipo" value="${k}" ${i === 0 ? 'checked' : ''}><span>${t.label}</span></label>`).join('')}
      </div>

      <label><span class="req">Quantidade</span>
        <div class="passo">
          <button type="button" data-passo="-1" aria-label="Diminuir">−</button>
          <input id="qtd" type="number" inputmode="numeric" min="1" step="1" value="1">
          <button type="button" data-passo="1" aria-label="Aumentar">+</button>
        </div>
      </label>

      <label><span class="req">Professor da aula</span>
        ${professores.length
          ? `<select id="prof"><option value="">Escolha o professor</option>${professores.map((p) => `<option ${p === lerProf() ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select>`
          : `<input id="prof" autocomplete="off" value="${esc(lerProf())}" placeholder="Nome do professor">`}
      </label>

      <label><span class="req">Data</span><input id="data" type="date" value="${hojeISO()}"></label>

      <details>
        <summary>Foto e observação (opcional)</summary>
        <div style="display:grid;gap:14px">
          <div class="foto-campo">
            <span class="foto-prev" id="foto-prev">Sem foto</span>
            <span class="btn arquivo">Tirar ou escolher foto<input id="foto" type="file" accept="image/*" capture="environment"></span>
          </div>
          <label>Observação<input id="obs" maxlength="200" placeholder="Ex.: ponta de prova quebrada"></label>
        </div>
      </details>

      <div class="erros" id="erros" role="alert"></div>
      <button class="prim grande" type="submit" id="enviar">Registrar</button>
    </form>`;

  const f = $('#f', main);

  // Registros guardados no celular (sem internet) esperando envio
  function avisoFila() {
    const n = filaPendente().length; const e = filaComErro();
    $('#aviso-fila', main).innerHTML = (n ? `<div class="faixa">${n} ${n === 1 ? 'registro guardado' : 'registros guardados'} neste celular, esperando internet. <button type="button" class="link" id="enviar-fila">Enviar agora</button></div>` : '')
      + (e.length ? `<div class="erros">Não deu para enviar ${e.length === 1 ? 'um registro guardado' : `${e.length} registros guardados`}: ${e.map((x) => esc(x.erro)).join('; ')}. Avise o professor. <button type="button" class="link" id="ok-erros">Entendi</button></div>` : '');
    $('#enviar-fila', main)?.addEventListener('click', async () => { const r = await enviarFila(store); toast(r.enviados ? `${r.enviados} enviados.` : 'Ainda sem internet.'); avisoFila(); });
    $('#ok-erros', main)?.addEventListener('click', () => { limparErrosFila(); avisoFila(); });
  }
  avisoFila();

  function desenharItem() {
    const area = $('#area-item', main);
    if (escolhido) {
      area.innerHTML = `
        <div class="escolhido">
          ${thumb(escolhido)}
          <div><b>${esc(escolhido.nome)}</b><br><span class="muted small">${esc(escolhido.local || escolhido.categoria || '')}, em estoque: <span class="num">${escolhido.qtd}</span></span></div>
          <button type="button" class="link" id="trocar">Trocar</button>
        </div>`;
      $('#trocar', area).onclick = () => { escolhido = null; desenharItem(); $('#busca', main).focus(); };
      carregarFotosVisiveis(area, store);
      return;
    }
    area.innerHTML = `
      <label><span class="req">Material</span>
        <input id="busca" type="search" autocomplete="off" placeholder="Digite: multímetro, cabo, bobina…">
      </label>
      <div class="busca-res" id="res"></div>`;
    const busca = $('#busca', area);
    const res = $('#res', area);
    const filtrar = () => {
      const q = normalizar(busca.value.trim());
      const lista = (q ? itens.filter((i) => normalizar(`${i.nome} ${i.categoria} ${i.especificacoes}`).includes(q)) : itens).slice(0, q ? 8 : 5);
      res.innerHTML = lista.length
        ? lista.map((i) => `<button type="button" data-id="${esc(i.id)}">${thumb(i)}<span><b>${esc(i.nome)}</b><br><span class="muted small">${esc(i.local || i.categoria || '')}, ${i.qtd} em estoque</span></span></button>`).join('')
        : '<p class="muted small">Nenhum item com esse nome. Avise o professor para cadastrar.</p>';
    };
    busca.addEventListener('input', () => { filtrar(); carregarFotosVisiveis(res, store); });
    res.addEventListener('click', (e) => {
      const id = e.target.closest('[data-id]')?.dataset.id;
      if (!id) return;
      escolhido = itens.find((i) => i.id === id);
      desenharItem();
    });
    filtrar();
    carregarFotosVisiveis(res, store);
  }
  desenharItem();

  $$('[data-passo]', main).forEach((b) => b.addEventListener('click', () => {
    const el = $('#qtd', main);
    el.value = Math.max(1, (parseInt(el.value, 10) || 0) + Number(b.dataset.passo));
  }));

  $('#foto', main).addEventListener('change', async (e) => {
    const arq = e.target.files?.[0];
    if (!arq) return;
    try {
      foto = await comprimirImagem(arq, { maxLado: 900 });
      $('#foto-prev', main).outerHTML = `<img class="foto-prev" id="foto-prev" src="${foto}" alt="Foto anexada">`;
    } catch { toast('Não consegui ler essa imagem.'); }
  });

  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const mov = {
      itemId: escolhido?.id,
      tipo: f.tipo.value,
      qtd: parseInt($('#qtd', main).value, 10),
      professor: $('#prof', main).value.trim(),
      data: $('#data', main).value,
      obs: $('#obs', main).value.trim(),
      temFoto: !!foto,
    };
    const erros = validarMovimento(mov, escolhido);
    $('#erros', main).innerHTML = erros.map(esc).join('<br>');
    if (erros.length) return;

    const btn = $('#enviar', main);
    btn.disabled = true; btn.textContent = 'Registrando…';
    try {
      const id = await store.registrarMovimento(mov);
      if (foto) await store.salvarFoto(`mov_${id}`, foto).catch(() => toast('Registrado, mas a foto não foi salva.'));
      gravarProf(mov.professor);
      telaSucesso(mov, id);
    } catch (err) {
      if (ehErroDeRede(err)) {
        // sem internet: guarda no celular e manda depois (a foto fica de fora para não lotar a memória)
        guardarNaFila({ ...mov, temFoto: false });
        gravarProf(mov.professor);
        telaSucesso(mov, null, true);
        return;
      }
      $('#erros', main).textContent = err.message;
      btn.disabled = false; btn.textContent = 'Registrar';
    }
  });

  function telaSucesso(mov, id, offline = false) {
    main.innerHTML = `
      <div class="rapido">
        <div class="ok-tela">
          <b>${offline ? 'Guardado' : 'Registrado'}</b>
          <p>${esc(TIPOS[mov.tipo].label)} de <span class="num">${mov.qtd}</span> × ${esc(escolhido.nome)}</p>
          <p class="muted small">${esc(mov.professor)}, ${esc(mov.data.split('-').reverse().join('/'))}</p>
          ${offline ? '<p class="small">Sem internet agora. O registro ficou guardado neste celular e será enviado sozinho quando a conexão voltar.</p>' : ''}
          <button class="prim grande" type="button" id="novo">Novo registro</button>
          ${id ? '<button type="button" id="desfazer">Desfazer (errei)</button><p class="muted small" id="prazo"></p>' : ''}
          ${store.podeEditar() ? '<a href="#painel">Voltar ao início</a>' : ''}
        </div>
      </div>`;
    $('#novo', main).onclick = () => render(main, store, null);
    if (!id) return;
    // Desfazer só nos 2 primeiros minutos (a regra do Firebase também exige isso).
    const fim = Date.now() + 120_000;
    const tique = () => {
      const s = Math.ceil((fim - Date.now()) / 1000);
      const b = $('#desfazer', main);
      if (!b) { clearInterval(t); return; }
      if (s <= 0) { b.remove(); $('#prazo', main).textContent = ''; clearInterval(t); return; }
      $('#prazo', main).textContent = `Dá para desfazer por mais ${s} s.`;
    };
    const t = setInterval(tique, 1000); tique();
    $('#desfazer', main).onclick = async () => {
      try {
        await store.anularMovimento(id, 'Desfeito por quem registrou');
        clearInterval(t);
        toast('Registro desfeito.');
        render(main, store, escolhido.id);
      } catch (e) { toast(e.message); }
    };
  }
}
