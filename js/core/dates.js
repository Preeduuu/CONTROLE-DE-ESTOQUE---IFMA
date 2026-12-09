// Datas sempre no fuso local, no formato AAAA-MM-DD (nunca toISOString, que usa UTC).

export function isoLocal(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export const hojeISO = () => isoLocal(new Date());

export function diasAtrasISO(dias, agora = new Date()) {
  const d = new Date(agora);
  d.setDate(d.getDate() - dias);
  return isoLocal(d);
}

// "2026-12-09" -> timestamp ao meio-dia local (evita escorregar de dia por fuso)
export function isoParaMs(iso) {
  const [a, m, d] = iso.split('-').map(Number);
  return new Date(a, m - 1, d, 12).getTime();
}

export function fmtData(iso) {
  if (!iso) return '';
  const [a, m, d] = iso.split('-');
  return `${d}/${m}/${a}`;
}
