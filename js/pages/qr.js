// Gera QR Codes para imprimir: um geral (porta do lab) e etiquetas por item (gaveta/armário).
// Biblioteca: qrcode-generator (carregada no index.html via cdnjs).

import { $, esc, copiarTexto, toast } from '../ui/dom.js';

function svgQR(texto) {
  if (typeof window.qrcode !== 'function') return '<p class="muted small">Biblioteca de QR não carregou.</p>';
  const qr = window.qrcode(0, 'M');
  qr.addData(texto);
  qr.make();
  return qr.createSvgTag({ cellSize: 8, margin: 4, scalable: true }); // margem de 4 módulos = zona livre que facilita a leitura
}

export async function render(main, store) {
  const itens = (await store.listarItens()).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const base = location.href.split('#')[0];
  const urlGeral = `${base}#registrar`;
  let selecionados = new Set();

  main.innerHTML = `
    <div class="cab">
      <div><h1>QR codes</h1><p>Imprima o geral para a porta do laboratório e etiquetas para gavetas e armários. A etiqueta do item já abre o registro com o material escolhido.</p></div>
      <button type="button" class="prim nao-imprime" id="imprimir">Imprimir</button>
    </div>
    <section>
      <div class="qr-geral">
        <div class="etiqueta">${svgQR(urlGeral)}<b>Registrar material</b><small>Retirada, devolução, falta ou avaria</small></div>
        <div class="nao-imprime" style="max-width:52ch">
          <p class="small">Endereço codificado:</p>
          <p class="num small" style="white-space:normal;overflow-wrap:anywhere;margin:4px 0 10px">${esc(urlGeral)}</p>
          <button type="button" id="copiar-url">Copiar endereço</button>
          <p class="muted small" style="margin-top:10px">Os QR codes apontam para o endereço onde este app está aberto. Gere as etiquetas definitivas depois de publicar no GitHub Pages.</p>
        </div>
      </div>
    </section>
    <section>
      <div class="cab nao-imprime" style="margin-bottom:12px">
        <h2>Etiquetas por item</h2>
        <div class="barra">
          <button type="button" id="todos">Selecionar todos</button>
          <button type="button" id="nenhum">Limpar</button>
        </div>
      </div>
      <div class="nao-imprime" id="escolha" style="display:flex;flex-wrap:wrap;gap:6px 16px;margin-bottom:18px">
        ${itens.map((i) => `<label class="check small"><input type="checkbox" value="${esc(i.id)}"> ${esc(i.nome)}</label>`).join('')}
      </div>
      <div class="etiquetas" id="etiquetas"></div>
    </section>`;

  function desenharEtiquetas() {
    const lista = itens.filter((i) => selecionados.has(i.id));
    $('#etiquetas', main).innerHTML = lista.length
      ? lista.map((i) => `<div class="etiqueta">${svgQR(`${base}#registrar-${i.id}`)}<b>${esc(i.nome)}</b><small>${esc(i.local || i.categoria || '')}</small></div>`).join('')
      : '<div class="vazio nao-imprime" style="grid-column:1/-1">Marque os itens acima para gerar as etiquetas.</div>';
  }
  const sincronizar = () => main.querySelectorAll('#escolha input').forEach((c) => { c.checked = selecionados.has(c.value); });

  $('#escolha', main).addEventListener('change', (e) => {
    if (e.target.checked) selecionados.add(e.target.value); else selecionados.delete(e.target.value);
    desenharEtiquetas();
  });
  $('#todos', main).onclick = () => { selecionados = new Set(itens.map((i) => i.id)); sincronizar(); desenharEtiquetas(); };
  $('#nenhum', main).onclick = () => { selecionados.clear(); sincronizar(); desenharEtiquetas(); };
  $('#copiar-url', main).onclick = () => copiarTexto(urlGeral);
  $('#imprimir', main).onclick = () => { try { window.print(); } catch { toast('Impressão indisponível aqui; funciona no site publicado.'); } };
  desenharEtiquetas();
}
