// CSV com ";" e BOM, que é o que o Excel em português abre sem bagunçar acentos e colunas.

const celula = (v) => {
  const s = v == null ? '' : String(v);
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** colunas: [{ titulo, valor: (linha) => any }] */
export function paraCSV(linhas, colunas, { bom = true } = {}) {
  const cab = colunas.map((c) => celula(c.titulo)).join(';');
  const corpo = linhas.map((l) => colunas.map((c) => celula(c.valor(l))).join(';'));
  return (bom ? '﻿' : '') + [cab, ...corpo].join('\r\n');
}

/**
 * Lê CSV colado ou vindo de arquivo (Excel/Planilhas). Detecta ";" ou "," sozinho,
 * respeita aspas ("a;b" e "" dentro de aspas) e ignora linhas vazias. Devolve uma lista de linhas (arrays).
 */
export function lerCSV(texto) {
  const t = String(texto || '').replace(/^﻿/, '');
  const primeira = t.split(/\r?\n/)[0] || '';
  const sep = (primeira.match(/;/g) || []).length >= (primeira.match(/,/g) || []).length ? ';' : (primeira.includes('\t') ? '\t' : ',');
  const linhas = []; let campo = ''; let linha = []; let aspas = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (aspas) {
      if (c === '"' && t[i + 1] === '"') { campo += '"'; i++; }
      else if (c === '"') aspas = false;
      else campo += c;
    } else if (c === '"') aspas = true;
    else if (c === sep) { linha.push(campo); campo = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++;
      linha.push(campo); campo = '';
      if (linha.some((x) => x.trim() !== '')) linhas.push(linha);
      linha = [];
    } else campo += c;
  }
  linha.push(campo);
  if (linha.some((x) => x.trim() !== '')) linhas.push(linha);
  return linhas.map((l) => l.map((x) => x.trim()));
}
