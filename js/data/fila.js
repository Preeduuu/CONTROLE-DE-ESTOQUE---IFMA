// FILA OFFLINE (v5): se o Wi-Fi do lab cair na hora do registro, o registro fica guardado
// no celular do aluno e é enviado sozinho quando a internet voltar (ou ao abrir o app de novo).
// Só erros de conexão vão para a fila; erro de regra (ex.: estoque insuficiente) aparece na hora.

const CHAVE = 'labestoque:fila';
const CHAVE_ERROS = 'labestoque:fila-erros';

const ler = (k) => { try { return JSON.parse(localStorage.getItem(k) || '[]'); } catch { return []; } };
const gravar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sem espaço */ } };

export const filaPendente = () => ler(CHAVE);
export const filaComErro = () => ler(CHAVE_ERROS);
export const limparErrosFila = () => gravar(CHAVE_ERROS, []);

/** O erro foi de conexão (e não de regra)? */
export function ehErroDeRede(e) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  const t = `${e?.code || ''} ${e?.message || ''}`;
  return /unavailable|offline|network|Failed to fetch|deadline-exceeded/i.test(t);
}

export function guardarNaFila(mov) {
  const fila = ler(CHAVE);
  fila.push({ ...mov, guardadoEm: Date.now() });
  gravar(CHAVE, fila);
}

let enviando = false;
/** Tenta enviar tudo que está na fila. Devolve quantos foram e quantos deram erro de regra. */
export async function enviarFila(store) {
  if (enviando) return { enviados: 0, erros: 0 };
  enviando = true;
  let enviados = 0, erros = 0;
  try {
    const fila = ler(CHAVE);
    const resta = [];
    for (const item of fila) {
      const { guardadoEm, ...mov } = item;
      try { await store.registrarMovimento({ ...mov, obs: [mov.obs, 'enviado depois (sem internet na hora)'].filter(Boolean).join('; ') }); enviados += 1; }
      catch (e) {
        if (ehErroDeRede(e)) resta.push(item);
        else { erros += 1; gravar(CHAVE_ERROS, [...ler(CHAVE_ERROS), { ...item, erro: e.message }]); }
      }
    }
    gravar(CHAVE, resta);
  } finally { enviando = false; }
  return { enviados, erros };
}
