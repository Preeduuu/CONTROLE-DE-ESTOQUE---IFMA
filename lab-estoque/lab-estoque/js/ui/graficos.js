// Gráficos do relatório (v4), sem biblioteca externa.
// Regras seguidas (guia de visualização de dados):
//  - barras finas (≤ 24 px), ponta arredondada de 4 px, base reta, crescendo de uma linha de base só;
//  - grade de 1 px discreta; um eixo só; números só onde ajudam (no fim da barra / no maior valor);
//  - legenda quando há 2+ séries; dica ao passar o mouse/dedo; tabela alternativa em cada gráfico;
//  - cores: azul = quantidades, laranja = ocorrências (par validado para daltonismo).

import { esc } from './dom.js';

/**
 * Barras horizontais em HTML (uma linha por item).
 * A barra ocupa no máximo (largura − 64 px), deixando espaço para o número na ponta.
 * `referencia` desenha um traço vertical em cada linha (ex.: 100 % = o necessário).
 */
export function barrasHorizontais(linhas, { cor = 'azul', max, referencia } = {}) {
  if (!linhas.length) return '<div class="vazio">Sem dados no período.</div>';
  const topo = max ?? Math.max(...linhas.map((l) => l.valor), 1);
  const frac = (v) => Math.max(0, Math.min(1, v / topo));
  const pos = (v) => `calc((100% - 64px) * ${frac(v).toFixed(4)})`;
  return `<div class="hbar" role="list">
    ${linhas.map((l) => `
      <div class="hbar-linha" role="listitem" data-tip="${esc(l.tip || `${l.rotulo}: ${l.texto ?? l.valor}`)}">
        <span class="hbar-rot">${esc(l.rotulo)}</span>
        <span class="hbar-trilho">
          <i class="hbar-barra ${cor}" style="width:${pos(l.valor)}"></i><b class="hbar-val">${esc(l.texto ?? String(l.valor))}</b>
          ${referencia != null ? `<i class="hbar-ref" style="left:${pos(referencia)}"></i>` : ''}
        </span>
      </div>`).join('')}
  </div>`;
}

/** Retângulo com só os cantos de cima arredondados (ponta da coluna). */
function colunaPath(x, y, w, h, r) {
  if (h <= 0) return '';
  const rr = Math.min(r, h, w / 2);
  return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`;
}

const passoBonito = (max) => {
  const alvo = max / 4;
  const pot = 10 ** Math.floor(Math.log10(Math.max(alvo, 1)));
  return [1, 2, 5, 10].map((m) => m * pot).find((p) => p >= alvo) || pot * 10;
};

/**
 * Colunas (empilhadas se houver 2+ séries) desenhadas em SVG no tamanho real do contêiner.
 * dados: [{ rotulo, valores: { chave: número }, tip }]
 * series: [{ chave, nome, cor: 'azul' | 'laranja' }]
 * Retorna uma função que desliga o redimensionamento automático.
 */
export function colunas(fig, dados, series, { formatar = (v) => String(v), rotularMaior = true } = {}) {
  const svg = fig.querySelector('svg');
  const desenhar = () => {
    const W = svg.clientWidth, H = svg.clientHeight;
    if (!W || !H) return;
    const estreito = W < 420;
    const m = { t: 22, r: 8, b: 26, l: estreito ? 34 : 44 };
    const totais = dados.map((d) => series.reduce((s, se) => s + (d.valores[se.chave] || 0), 0));
    const maxV = Math.max(...totais, 1);
    const passo = passoBonito(maxV);
    const topo = Math.ceil(maxV / passo) * passo;
    const y = (v) => m.t + (H - m.t - m.b) * (1 - v / topo);
    const banda = (W - m.l - m.r) / dados.length;
    const larg = Math.min(24, banda * 0.6);
    const GAP = 2;
    let out = '';
    for (let v = 0; v <= topo; v += passo) {
      out += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}" class="grade"/>`;
      out += `<text x="${m.l - 6}" y="${y(v) + 4}" text-anchor="end" class="eixo">${esc(formatar(v))}</text>`;
    }
    const cadaRotulo = Math.ceil(dados.length / Math.max(1, Math.floor((W - m.l) / (estreito ? 44 : 56))));
    const iMaior = totais.indexOf(maxV);
    dados.forEach((d, i) => {
      const cx = m.l + banda * i + banda / 2;
      const x = cx - larg / 2;
      let base = 0;
      const segs = series.filter((se) => (d.valores[se.chave] || 0) > 0);
      segs.forEach((se, k) => {
        const v = d.valores[se.chave];
        const y0 = y(base), y1 = y(base + v);
        const alto = y0 - y1 - (k > 0 ? GAP : 0);
        const ultimo = k === segs.length - 1;
        out += ultimo
          ? `<path d="${colunaPath(x, y1, larg, alto, 4)}" class="serie-${se.cor}"/>`
          : `<rect x="${x}" y="${y1}" width="${larg}" height="${Math.max(0, alto)}" class="serie-${se.cor}"/>`;
        base += v;
      });
      if (i % cadaRotulo === 0 || i === dados.length - 1) {
        out += `<text x="${cx}" y="${H - 8}" text-anchor="middle" class="eixo">${esc(d.rotulo)}</text>`;
      }
      if (rotularMaior && i === iMaior && maxV > 0) {
        out += `<text x="${cx}" y="${y(maxV) - 6}" text-anchor="middle" class="valor">${esc(formatar(maxV))}</text>`;
      }
      // área de toque maior que a coluna, com a dica
      out += `<rect x="${m.l + banda * i}" y="${m.t}" width="${banda}" height="${H - m.t - m.b}" class="alvo" data-tip="${esc(d.tip)}"/>`;
    });
    out += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(0)}" y2="${y(0)}" class="base"/>`;
    svg.innerHTML = out;
    // viewBox = o desenho se ajusta (sem distorcer) se o espaço mudar, por exemplo na folha A4 ao imprimir
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('preserveAspectRatio', 'xMinYMin meet');
  };
  const ro = new ResizeObserver(desenhar);
  ro.observe(svg);
  desenhar();
  return () => ro.disconnect();
}

/** Legenda (só para 2+ séries). */
export const legenda = (series) => (series.length < 2 ? '' : `<div class="legenda">${series.map((s) => `<span><i class="${s.cor}"></i>${esc(s.nome)}</span>`).join('')}</div>`);

/** Tabela alternativa de um gráfico (acessibilidade e conferência dos números). */
export function tabelaDados(colunasT, linhas) {
  return `<details class="ver-tabela"><summary>Ver os números em tabela</summary>
    <div class="tabela-wrap"><table><thead><tr>${colunasT.map((c, i) => `<th class="${i ? 'r' : ''}">${esc(c)}</th>`).join('')}</tr></thead>
    <tbody>${linhas.map((l) => `<tr>${l.map((v, i) => `<td class="${i ? 'r num' : ''}">${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>`;
}

/** Uma dica flutuante só para a página toda; aparece sobre qualquer elemento com data-tip. */
export function ligarDicas(raiz) {
  let dica = document.querySelector('.dica');
  if (!dica) { dica = document.createElement('div'); dica.className = 'dica'; dica.setAttribute('role', 'tooltip'); document.body.append(dica); }
  const mostrar = (e) => {
    const alvo = e.target.closest('[data-tip]');
    if (!alvo || !raiz.contains(alvo)) { dica.style.opacity = '0'; return; }
    dica.textContent = alvo.getAttribute('data-tip');
    const x = Math.min(e.clientX + 14, window.innerWidth - dica.offsetWidth - 8);
    const yy = e.clientY - dica.offsetHeight - 12 < 8 ? e.clientY + 18 : e.clientY - dica.offsetHeight - 12;
    dica.style.transform = `translate(${Math.max(8, x)}px, ${yy}px)`;
    dica.style.opacity = '1';
  };
  const esconder = () => { dica.style.opacity = '0'; };
  raiz.addEventListener('pointermove', mostrar);
  raiz.addEventListener('pointerdown', mostrar);
  raiz.addEventListener('pointerleave', esconder);
  return () => { raiz.removeEventListener('pointermove', mostrar); raiz.removeEventListener('pointerdown', mostrar); esconder(); };
}
