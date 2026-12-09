// Comprime a foto no próprio celular antes de salvar.
// Motivo: o Cloud Storage do Firebase exige o plano pago (Blaze). Uma foto de
// ~800 px em JPEG fica entre 40 e 120 KB e cabe num documento do Firestore (limite 1 MB).

export async function comprimirImagem(arquivo, { maxLado = 800, qualidade = 0.72, limiteBytes = 300_000 } = {}) {
  const bitmap = await createImageBitmap(arquivo);
  const escala = Math.min(1, maxLado / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * escala);
  canvas.height = Math.round(bitmap.height * escala);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();

  let q = qualidade;
  let url = canvas.toDataURL('image/jpeg', q);
  while (url.length * 0.75 > limiteBytes && q > 0.35) {
    q -= 0.1;
    url = canvas.toDataURL('image/jpeg', q);
  }
  return url;
}
